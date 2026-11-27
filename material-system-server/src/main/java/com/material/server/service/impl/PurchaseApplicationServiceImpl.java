package com.material.server.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.material.server.auth.UserContext;
import com.material.server.client.ApprovalClient;
import com.material.server.common.BusinessException;
import com.material.server.dto.PurchaseApplicationCreateDTO;
import com.material.server.entity.PurchaseApplication;
import com.material.server.entity.PurchaseApplicationAttachment;
import com.material.server.entity.PurchaseApplicationDetail;
import com.material.server.entity.SysDept;
import com.material.server.mapper.PurchaseApplicationAttachmentMapper;
import com.material.server.mapper.PurchaseApplicationDetailMapper;
import com.material.server.mapper.PurchaseApplicationMapper;
import com.material.server.service.NotifyMessageService;
import com.material.server.service.PurchaseApplicationService;
import com.material.server.service.SysDeptService;
import com.material.server.vo.PurchaseApplicationVO;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class PurchaseApplicationServiceImpl
        extends ServiceImpl<PurchaseApplicationMapper, PurchaseApplication>
        implements PurchaseApplicationService {

    private static final Logger log = LoggerFactory.getLogger(PurchaseApplicationServiceImpl.class);

    /** 业务场景类型（与审批中心 business_type 约定，流程路由 key = purchaseApplication） */
    public static final String BUSINESS_TYPE = "purchase_application";

    private final PurchaseApplicationDetailMapper detailMapper;
    private final PurchaseApplicationAttachmentMapper attachmentMapper;
    private final ApprovalClient approvalClient;
    private final NotifyMessageService notifyMessageService;
    private final SysDeptService sysDeptService;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PurchaseApplicationVO createApplication(PurchaseApplicationCreateDTO dto) {
        PurchaseApplication entity = new PurchaseApplication();
        applyForm(entity, dto);
        entity.setApplicationNo(generateApplicationNo());
        entity.setStatus("draft");
        entity.setApplicant(currentUserName());
        entity.setApplicantAccount(currentUserName());
        entity.setApplyTime(LocalDate.now());
        entity.setLastModifiedBy(currentUserName());
        entity.setLastModifiedByAccount(currentUserName());
        save(entity);
        saveChildren(entity.getId(), dto);
        return toVO(entity);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PurchaseApplicationVO updateApplication(Long id, PurchaseApplicationCreateDTO dto) {
        PurchaseApplication exist = getById(id);
        if (exist == null) {
            throw new IllegalArgumentException("申请单不存在: " + id);
        }
        if (!"draft".equals(exist.getStatus()) && !"rejected".equals(exist.getStatus())) {
            throw new IllegalStateException("只有草稿或已驳回状态的申请单可编辑");
        }
        applyForm(exist, dto);
        exist.setLastModifiedBy(currentUserName());
        exist.setLastModifiedByAccount(currentUserName());
        updateById(exist);
        saveChildren(id, dto);
        return toVO(exist);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void submit(Long id) {
        PurchaseApplication exist = getById(id);
        if (exist == null) {
            throw new IllegalArgumentException("申请单不存在: " + id);
        }
        if (!"draft".equals(exist.getStatus()) && !"rejected".equals(exist.getStatus())) {
            throw new IllegalStateException("当前状态不允许提交审批");
        }
        // 集采仅专业公司（orgLevel=PRO）可发起（采购权责手册：集采由专业公司统一提报）
        if ("central".equals(exist.getPurchaseForm())) {
            SysDept company = exist.getCompanyId() == null ? null : sysDeptService.getById(exist.getCompanyId());
            if (company == null || !"PRO".equals(company.getOrgLevel())) {
                throw new BusinessException("集采采购形式仅限专业公司发起");
            }
        }
        // 先置 pending，再调审批中心代发起；发起失败则整体回滚回原状态
        exist.setStatus("pending");
        exist.setRejectReason(null);
        exist.setApplicantUserId(UserContext.get() == null ? null : UserContext.get().userId());
        exist.setLastModifiedBy(currentUserName());
        exist.setLastModifiedByAccount(currentUserName());
        updateById(exist);

        try {
            // P4 组织架构审批：发起时一次性注入部门链（链上第一条为本人部门，含各级 leaderUserId + 角色快照）
            List<Map<String, Object>> deptChain = exist.getApplicantUserId() == null
                    ? List.of() : sysDeptService.getDeptChain(exist.getApplicantUserId());
            Long chainDeptId = deptChain.isEmpty() ? null : ((Number) deptChain.get(0).get("deptId")).longValue();
            String chainDeptName = deptChain.isEmpty() ? null : String.valueOf(deptChain.get(0).get("deptName"));
            Map<String, String> startResult = approvalClient.startInstance(BUSINESS_TYPE, exist.getId(),
                    exist.getApplicationNo(), "常规采购申请-" + safeName(exist) + "-" + exist.getApplicationNo(),
                    buildApprovalFormData(exist), exist.getApplicantUserId(),
                    exist.getApplicant() == null ? currentUserName() : exist.getApplicant(),
                    chainDeptId, deptChain, chainDeptName);
            if ("passedThrough".equals(startResult.get("result"))) {
                // 免审直通：审批绑定未就绪且为 optional 模式，直接按审批通过落终态
                log.info("采购申请免审直通 applicationNo={} reason={}", exist.getApplicationNo(),
                        startResult.getOrDefault("reason", ""));
                onApprovalFinished(exist.getId(), null, "approved", "免审直通：" + startResult.getOrDefault("reason", ""));
                return;
            }
            exist.setApprovalInstanceId(startResult.get("instanceId"));
            // pass 兜底：流程在审批中心启动线程内已自动走完时不会再有终态回调，
            // 拿到响应后在当前事务内直接完成终态处理，并同步本地状态
            if ("true".equals(startResult.get("autoFinished"))) {
                onApprovalFinished(exist.getId(), startResult.get("instanceId"), "approved", "节点兜底自动通过");
                exist.setStatus("approved");
            }
            updateById(exist);
        } catch (Exception e) {
            log.error("发起审批失败，回滚申请单状态 applicationNo={}", exist.getApplicationNo(), e);
            throw new BusinessException(e.getMessage());
        }
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void revoke(Long id) {
        PurchaseApplication exist = getById(id);
        if (exist == null) {
            throw new IllegalArgumentException("申请单不存在: " + id);
        }
        if (!"pending".equals(exist.getStatus())) {
            throw new IllegalStateException("只有审批中状态可撤回");
        }
        // 联动审批中心撤回；审批人已处理时会失败并整体回滚
        approvalClient.withdrawInstance(exist.getApprovalInstanceId(), null);
        exist.setStatus("draft");
        exist.setApprovalInstanceId(null);
        exist.setLastModifiedBy(currentUserName());
        exist.setLastModifiedByAccount(currentUserName());
        updateById(exist);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void delete(Long id) {
        PurchaseApplication exist = getById(id);
        if (exist == null) {
            throw new IllegalArgumentException("申请单不存在: " + id);
        }
        if (!"draft".equals(exist.getStatus())) {
            throw new IllegalStateException("只有草稿状态的申请单可删除");
        }
        removeById(id);
        removeChildren(id);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void onApprovalFinished(Long id, String instanceId, String status, String comment) {
        PurchaseApplication exist = getById(id);
        if (exist == null) {
            log.warn("审批回调找不到申请单，忽略 businessId={} instanceId={}", id, instanceId);
            return;
        }
        // 幂等：实例 ID 不匹配或状态已终态时跳过
        if (exist.getApprovalInstanceId() != null && !exist.getApprovalInstanceId().equals(instanceId)) {
            log.warn("审批回调实例 ID 不匹配，忽略 applicationNo={} expected={} actual={}",
                    exist.getApplicationNo(), exist.getApprovalInstanceId(), instanceId);
            return;
        }
        if ("approved".equals(exist.getStatus()) || "rejected".equals(exist.getStatus())) {
            log.info("申请单已终态，跳过重复回调 applicationNo={} status={}", exist.getApplicationNo(), exist.getStatus());
            return;
        }

        switch (status) {
            case "approved" -> {
                // 常规采购审批通过只改状态（确认决策：不生成下游单据）
                exist.setStatus("approved");
                exist.setRejectReason(null);
            }
            case "rejected" -> {
                exist.setStatus("rejected");
                exist.setRejectReason(comment);
            }
            case "withdrawn" -> {
                exist.setStatus("draft");
                exist.setApprovalInstanceId(null);
            }
            default -> log.warn("未知审批终态，忽略 status={} applicationNo={}", status, exist.getApplicationNo());
        }
        updateById(exist);
        sendResultNotify(exist, status);
    }

    /** 表单字段落主表（create/update 共用） */
    private void applyForm(PurchaseApplication entity, PurchaseApplicationCreateDTO dto) {
        entity.setName(dto.getName());
        entity.setCompanyId(dto.getCompanyId());
        entity.setCompanyName(dto.getCompanyName());
        entity.setDepartmentId(dto.getDepartmentId());
        entity.setDepartmentName(dto.getDepartmentName());
        entity.setPurchaseMode(dto.getPurchaseMode());
        entity.setExpectDate(parseDate(dto.getExpectDate()));
        entity.setBudgetType(dto.getBudgetType());
        entity.setBudgetAmount(dto.getBudgetAmount());
        entity.setContactPerson(dto.getContactPerson());
        entity.setContactPhone(dto.getContactPhone());
        entity.setPurchaseForm(dto.getPurchaseForm());
        entity.setReceiveAddress(dto.getReceiveAddress());
        entity.setDetailAddress(dto.getDetailAddress());
        entity.setPurchaseType(dto.getPurchaseType());
        entity.setEngineeringRatio(dto.getEngineeringRatio());
        entity.setRemark(dto.getRemark());
        entity.setApplyRemark(dto.getApplyRemark());
    }

    /** 明细/附件整存整取：先删旧再插新 */
    private void saveChildren(Long applicationId, PurchaseApplicationCreateDTO dto) {
        removeChildren(applicationId);
        List<PurchaseApplicationCreateDTO.DetailDTO> details = dto.getDetails();
        if (details != null && !details.isEmpty()) {
            List<PurchaseApplicationDetail> rows = new ArrayList<>();
            for (int i = 0; i < details.size(); i++) {
                PurchaseApplicationCreateDTO.DetailDTO d = details.get(i);
                PurchaseApplicationDetail row = new PurchaseApplicationDetail();
                row.setApplicationId(applicationId);
                row.setGoodsCode(d.getGoodsCode());
                row.setGoodsName(d.getGoodsName());
                row.setCategory(d.getCategory());
                row.setSpec(d.getSpec());
                row.setQuantity(d.getQuantity());
                row.setSort(i);
                rows.add(row);
            }
            rows.forEach(detailMapper::insert);
        }
        List<PurchaseApplicationCreateDTO.AttachmentDTO> attachments = dto.getAttachments();
        if (attachments != null && !attachments.isEmpty()) {
            List<PurchaseApplicationAttachment> rows = new ArrayList<>();
            for (int i = 0; i < attachments.size(); i++) {
                PurchaseApplicationCreateDTO.AttachmentDTO a = attachments.get(i);
                PurchaseApplicationAttachment row = new PurchaseApplicationAttachment();
                row.setApplicationId(applicationId);
                row.setName(a.getName());
                row.setUrl(a.getUrl());
                row.setUploadTime(parseDateTime(a.getUploadTime()));
                row.setSort(i);
                rows.add(row);
            }
            rows.forEach(attachmentMapper::insert);
        }
    }

    private void removeChildren(Long applicationId) {
        LambdaQueryWrapper<PurchaseApplicationDetail> dq = new LambdaQueryWrapper<>();
        dq.eq(PurchaseApplicationDetail::getApplicationId, applicationId);
        detailMapper.delete(dq);
        LambdaQueryWrapper<PurchaseApplicationAttachment> aq = new LambdaQueryWrapper<>();
        aq.eq(PurchaseApplicationAttachment::getApplicationId, applicationId);
        attachmentMapper.delete(aq);
    }

    /** 审批发起 formData：主表关键字段 + 明细列表 */
    private Map<String, Object> buildApprovalFormData(PurchaseApplication entity) {
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("name", entity.getName());
        form.put("companyName", entity.getCompanyName());
        form.put("departmentName", entity.getDepartmentName());
        form.put("purchaseMode", entity.getPurchaseMode());
        form.put("purchaseForm", entity.getPurchaseForm());
        form.put("purchaseType", entity.getPurchaseType());
        form.put("budgetType", entity.getBudgetType());
        form.put("budgetAmount", entity.getBudgetAmount());
        form.put("expectDate", entity.getExpectDate() == null ? null : entity.getExpectDate().toString());
        form.put("receiveAddress", entity.getReceiveAddress());
        form.put("detailAddress", entity.getDetailAddress());
        form.put("remark", entity.getRemark());
        LambdaQueryWrapper<PurchaseApplicationDetail> dq = new LambdaQueryWrapper<>();
        dq.eq(PurchaseApplicationDetail::getApplicationId, entity.getId())
                .orderByAsc(PurchaseApplicationDetail::getSort);
        List<Map<String, Object>> details = new ArrayList<>();
        for (PurchaseApplicationDetail d : detailMapper.selectList(dq)) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("goodsCode", d.getGoodsCode());
            row.put("goodsName", d.getGoodsName());
            row.put("category", d.getCategory());
            row.put("spec", d.getSpec());
            row.put("quantity", d.getQuantity());
            details.add(row);
        }
        form.put("details", details);
        return form;
    }

    /** 审批结果通知申请人（approved/rejected 发，withdrawn 不发，免审直通不发）。通知失败仅记日志不回滚 */
    private void sendResultNotify(PurchaseApplication exist, String status) {
        if (!"approved".equals(status) && !"rejected".equals(status)) {
            return;
        }
        if (exist.getApprovalInstanceId() == null || exist.getApplicantUserId() == null) {
            return;
        }
        try {
            Map<String, Object> params = Map.of(
                    "businessNo", exist.getApplicationNo() == null ? "" : exist.getApplicationNo(),
                    "resultDesc", "approved".equals(status) ? "通过" : "不通过");
            notifyMessageService.sendByTemplate("approval_result", List.of(exist.getApplicantUserId()), params, null);
        } catch (Exception e) {
            log.error("采购申请审批结果通知发送失败 applicationNo={}", exist.getApplicationNo(), e);
        }
    }

    private String generateApplicationNo() {
        String date = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        // 原生 SQL 查最大编号（含软删行），避免编号复用后软删撞唯一索引
        String latest = baseMapper.selectMaxApplicationNo(date);
        long num = 1;
        if (latest != null) {
            try {
                num = Long.parseLong(latest.substring("CG".length() + date.length())) + 1;
            } catch (NumberFormatException ignored) {
            }
        }
        return String.format("CG%s%04d", date, num);
    }

    private String currentUserName() {
        return UserContext.get() == null ? null : UserContext.get().username();
    }

    private String safeName(PurchaseApplication entity) {
        return entity.getName() == null ? "" : entity.getName();
    }

    private LocalDate parseDate(String value) {
        if (value == null || value.isEmpty()) return null;
        return LocalDate.parse(value);
    }

    private LocalDateTime parseDateTime(String value) {
        if (value == null || value.isEmpty()) return null;
        return LocalDateTime.parse(value, DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
    }

    private PurchaseApplicationVO toVO(PurchaseApplication entity) {
        PurchaseApplicationVO vo = new PurchaseApplicationVO();
        vo.setId(entity.getId());
        vo.setApplicationNo(entity.getApplicationNo());
        vo.setStatus(entity.getStatus());
        vo.setName(entity.getName());
        vo.setCompanyId(entity.getCompanyId());
        vo.setCompanyName(entity.getCompanyName());
        vo.setDepartmentId(entity.getDepartmentId());
        vo.setDepartmentName(entity.getDepartmentName());
        vo.setPurchaseMode(entity.getPurchaseMode());
        vo.setExpectDate(entity.getExpectDate());
        vo.setBudgetType(entity.getBudgetType());
        vo.setBudgetAmount(entity.getBudgetAmount());
        vo.setContactPerson(entity.getContactPerson());
        vo.setContactPhone(entity.getContactPhone());
        vo.setPurchaseForm(entity.getPurchaseForm());
        vo.setReceiveAddress(entity.getReceiveAddress());
        vo.setDetailAddress(entity.getDetailAddress());
        vo.setPurchaseType(entity.getPurchaseType());
        vo.setEngineeringRatio(entity.getEngineeringRatio());
        vo.setRemark(entity.getRemark());
        vo.setApplyRemark(entity.getApplyRemark());
        vo.setApplicant(entity.getApplicant());
        vo.setApplicantAccount(entity.getApplicantAccount());
        vo.setApplicantUserId(entity.getApplicantUserId());
        vo.setApplyTime(entity.getApplyTime());
        vo.setApprovalInstanceId(entity.getApprovalInstanceId());
        vo.setRejectReason(entity.getRejectReason());
        vo.setLastModifiedBy(entity.getLastModifiedBy());
        vo.setLastModifiedByAccount(entity.getLastModifiedByAccount());
        vo.setCreateTime(entity.getCreateTime());
        vo.setUpdateTime(entity.getUpdateTime());
        return vo;
    }
}
