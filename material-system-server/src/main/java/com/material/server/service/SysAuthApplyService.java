package com.material.server.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.material.server.entity.SysAuthApply;

/**
 * 权限自助申请（P3，方案 V2.1 §7「员工自助申请：审批后自动授权」）。
 */
public interface SysAuthApplyService extends IService<SysAuthApply> {

    /**
     * 提交权限申请并发起审批。
     *
     * @return 申请单实体；审批绑定未就绪（passedThrough）时 status=failed，
     *         调用方（Controller）据此返回错误提示，记录保留供排查。
     */
    SysAuthApply submit(Long applicantId, String applicantName, String applyType,
                        Long targetId, String reason, Integer tempDays);

    /**
     * 申请人撤销审批中的申请：联动审批中心撤回后置 cancelled。
     */
    void cancel(Long id, Long userId);

    /**
     * 审批终态回调（幂等）：
     * approved → 写 sys_user_domain 门禁卡（tempDays 非空记 expire_at）+ 审计；
     * rejected → 存 reject_comment；withdrawn → 置 cancelled。
     */
    void onApprovalFinished(Long id, String instanceId, String status, String comment);
}
