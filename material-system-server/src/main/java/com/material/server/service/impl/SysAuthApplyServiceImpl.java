package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.material.server.client.ApprovalClient;
import com.material.server.common.BusinessException;
import com.material.server.entity.SysAuthApply;
import com.material.server.entity.SysDomain;
import com.material.server.entity.SysUserDomain;
import com.material.server.mapper.SysAuthApplyMapper;
import com.material.server.mapper.SysUserDomainMapper;
import com.material.server.service.AuditService;
import com.material.server.service.NotifyMessageService;
import com.material.server.service.SysAuthApplyService;
import com.material.server.service.SysDeptService;
import com.material.server.service.SysDomainService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 权限自助申请实现（P3）。
 * 防提权双保险：① 业务绑定必须为 required 必审模式（passedThrough 直接置 failed 不授权）；
 * ② 回调授权动作幂等（已持有有效门禁卡则跳过 insert）。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SysAuthApplyServiceImpl
        extends ServiceImpl<SysAuthApplyMapper, SysAuthApply>
        implements SysAuthApplyService {

    /** 业务场景类型（与审批中心 business_type 约定） */
    public static final String BUSINESS_TYPE = "permission_application";

    /** P3 仅开放域权限申请，ROLE_GRANT 预留 */
    public static final String APPLY_TYPE_DOMAIN = "DOMAIN_ACCESS";

    private final SysUserDomainMapper sysUserDomainMapper;
    private final SysDomainService sysDomainService;
    private final SysDeptService sysDeptService;
    private final ApprovalClient approvalClient;
    private final AuditService auditService;
    private final NotifyMessageService notifyMessageService;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public SysAuthApply submit(Long applicantId, String applicantName, String applyType,
                               Long targetId, String reason, Integer tempDays) {
        if (!APPLY_TYPE_DOMAIN.equals(applyType)) {
            throw new BusinessException("暂仅支持域权限申请（DOMAIN_ACCESS）");
        }
        if (targetId == null) {
            throw new BusinessException("请选择目标域");
        }
        if (tempDays != null && (tempDays < 1 || tempDays > 30)) {
            throw new BusinessException("临时授权期限须为 1-30 天，留空表示永久");
        }
        SysDomain domain = sysDomainService.getById(targetId);
        if (domain == null) {
            throw new BusinessException("目标域不存在: " + targetId);
        }
        // 已持有有效门禁卡（含未到期临时卡）则无需申请
        Long held = sysUserDomainMapper.selectCount(new LambdaQueryWrapper<SysUserDomain>()
                .eq(SysUserDomain::getUserId, applicantId)
                .eq(SysUserDomain::getDomainId, targetId)
                .and(w -> w.isNull(SysUserDomain::getExpireAt).or().gt(SysUserDomain::getExpireAt, LocalDateTime.now())));
        if (held > 0) {
            throw new BusinessException("您已持有该域的有效权限，无需申请");
        }
        // 同目标已有审批中的申请
        Long pending = count(new LambdaQueryWrapper<SysAuthApply>()
                .eq(SysAuthApply::getApplicantId, applicantId)
                .eq(SysAuthApply::getApplyType, applyType)
                .eq(SysAuthApply::getTargetId, targetId)
                .eq(SysAuthApply::getStatus, "pending"));
        if (pending > 0) {
            throw new BusinessException("该域已有审批中的申请，请勿重复提交");
        }

        SysAuthApply entity = new SysAuthApply();
        entity.setApplicantId(applicantId);
        entity.setApplicantName(applicantName);
        entity.setApplyType(applyType);
        entity.setTargetId(targetId);
        entity.setTargetName(domain.getDomainName());
        entity.setReason(reason);
        entity.setTempDays(tempDays);
        entity.setStatus("pending");
        save(entity);

        try {
            Map<String, Object> formData = new LinkedHashMap<>();
            formData.put("申请类型", "域权限申请（DOMAIN_ACCESS）");
            formData.put("目标域", domain.getDomainName());
            formData.put("申请理由", reason);
            formData.put("授权期限", tempDays == null ? "永久" : tempDays + " 天（临时授权）");
            // P4 组织架构审批：发起时一次性注入部门链（链上第一条为本人部门）
            List<Map<String, Object>> deptChain = sysDeptService.getDeptChain(applicantId);
            Long deptId = deptChain.isEmpty() ? null : (Long) deptChain.get(0).get("deptId");
            String deptName = deptChain.isEmpty() ? null : String.valueOf(deptChain.get(0).get("deptName"));
            // 空串兜底：null 不注入流程变量会导致条件表达式求值失败，空串保证不匹配任何条件走默认分支
            formData.put("deptName", deptName == null ? "" : deptName);
            Map<String, String> startResult = approvalClient.startInstance(BUSINESS_TYPE, entity.getId(),
                    "PA" + entity.getId(), "域申请-" + domain.getDomainName() + "-" + applicantName,
                    formData, applicantId, applicantName, deptId, deptChain, deptName);
            if ("passedThrough".equals(startResult.get("result"))) {
                // 防提权：权限申请不允许免审直通。置 failed 落库留痕（不抛异常，避免事务回滚丢失记录），
                // 由 Controller 转错误提示
                log.warn("权限申请 passedThrough，置 failed applyId={} reason={}", entity.getId(), startResult.get("reason"));
                entity.setStatus("failed");
                updateById(entity);
                return entity;
            }
            entity.setApprovalInstanceId(startResult.get("instanceId"));
            // P4 pass 兜底：流程在审批中心启动线程内已自动走完（如 pass 全跳过）时不会产生任务、
            // 也不会再有终态回调（启动期同步回调早于本事务提交，会被回调幂等逻辑吞掉）；
            // 拿到响应后在当前事务内直接完成终态处理，并同步本地状态防止下方 updateById 用 pending 覆盖
            if ("true".equals(startResult.get("autoFinished"))) {
                onApprovalFinished(entity.getId(), startResult.get("instanceId"), "approved", "节点兜底自动通过");
                entity.setStatus("approved");
            }
            updateById(entity);
        } catch (Exception e) {
            log.error("发起审批失败，回滚申请单 applyId={}", entity.getId(), e);
            // 文案透传：审批侧错误信息已明确到具体层（绑定停用/流程未发布/流程停用）
            throw new BusinessException(e.getMessage());
        }
        return entity;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void cancel(Long id, Long userId) {
        SysAuthApply exist = getById(id);
        if (exist == null) {
            throw new BusinessException("申请单不存在: " + id);
        }
        if (!userId.equals(exist.getApplicantId())) {
            throw new BusinessException("只能撤销本人的申请");
        }
        if (!"pending".equals(exist.getStatus())) {
            throw new BusinessException("只有审批中的申请可撤销");
        }
        // 联动审批中心撤回；审批人已处理时会失败并整体回滚
        approvalClient.withdrawInstance(exist.getApprovalInstanceId(), "申请人主动撤销");
        exist.setStatus("cancelled");
        exist.setApprovalInstanceId(null);
        updateById(exist);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void onApprovalFinished(Long id, String instanceId, String status, String comment) {
        SysAuthApply exist = getById(id);
        if (exist == null) {
            log.warn("审批回调找不到权限申请，忽略 businessId={} instanceId={}", id, instanceId);
            return;
        }
        // 幂等一：实例 ID 不匹配时跳过
        if (exist.getApprovalInstanceId() != null && !exist.getApprovalInstanceId().equals(instanceId)) {
            log.warn("审批回调实例 ID 不匹配，忽略 applyId={} expected={} actual={}",
                    id, exist.getApprovalInstanceId(), instanceId);
            return;
        }
        // 幂等二：已非审批中（终态/failed）时跳过
        if (!"pending".equals(exist.getStatus())) {
            log.info("权限申请已非审批中，跳过重复回调 applyId={} status={}", id, exist.getStatus());
            return;
        }

        switch (status) {
            case "approved" -> {
                LocalDateTime now = LocalDateTime.now();
                // 幂等三：授权动作幂等——已持有有效门禁卡（回调重放）时跳过 insert
                Long held = sysUserDomainMapper.selectCount(new LambdaQueryWrapper<SysUserDomain>()
                        .eq(SysUserDomain::getUserId, exist.getApplicantId())
                        .eq(SysUserDomain::getDomainId, exist.getTargetId())
                        .and(w -> w.isNull(SysUserDomain::getExpireAt).or().gt(SysUserDomain::getExpireAt, now)));
                if (held == 0) {
                    SysUserDomain grant = new SysUserDomain();
                    grant.setUserId(exist.getApplicantId());
                    grant.setDomainId(exist.getTargetId());
                    grant.setGrantedAt(now);
                    grant.setExpireAt(exist.getTempDays() == null ? null : now.plusDays(exist.getTempDays()));
                    sysUserDomainMapper.insert(grant);
                    Map<String, Object> detail = new LinkedHashMap<>();
                    detail.put("action", "applyGrant");
                    detail.put("applyId", id);
                    detail.put("type", exist.getTempDays() == null ? "permanent" : "tempGrant");
                    detail.put("expireAt", grant.getExpireAt() == null ? "permanent" : grant.getExpireAt().toString());
                    auditService.logAuthzChange("AUTHZ_CHANGE", exist.getTargetId(),
                            "user:" + exist.getApplicantId(), detail);
                }
                exist.setStatus("approved");
                exist.setGrantTime(now);
                exist.setRejectComment(null);
            }
            case "rejected" -> {
                exist.setStatus("rejected");
                exist.setRejectComment(comment);
            }
            case "withdrawn" -> {
                exist.setStatus("cancelled");
                exist.setApprovalInstanceId(null);
            }
            default -> log.warn("未知审批终态，忽略 status={} applyId={}", status, id);
        }
        updateById(exist);
        sendResultNotify(exist, status);
    }

    /**
     * 审批结果通知申请人（approved/rejected 发，withdrawn 不发）。
     * 免审直通不发：权限申请场景 passedThrough 直接置 failed 且 instanceId 为 null；
     * 节点兜底自动通过（autoFinished）有真实 instanceId，按 approved 正常发。
     * 通知失败仅记日志，不回滚审批事务（与终态回调同策略）。
     */
    private void sendResultNotify(SysAuthApply exist, String status) {
        if (!"approved".equals(status) && !"rejected".equals(status)) {
            return;
        }
        if (exist.getApprovalInstanceId() == null || exist.getApplicantId() == null) {
            return;
        }
        try {
            Map<String, Object> params = Map.of(
                    "businessNo", "PA" + exist.getId(),
                    "resultDesc", "approved".equals(status) ? "通过" : "不通过",
                    "targetName", exist.getTargetName() == null ? "" : exist.getTargetName());
            notifyMessageService.sendByTemplate("approval_result", List.of(exist.getApplicantId()), params, null);
        } catch (Exception e) {
            log.error("权限申请审批结果通知发送失败 applyId={}", exist.getId(), e);
        }
    }
}
