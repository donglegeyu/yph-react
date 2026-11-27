package com.material.server.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.material.server.dto.PurchaseApplicationCreateDTO;
import com.material.server.entity.PurchaseApplication;
import com.material.server.vo.PurchaseApplicationVO;

public interface PurchaseApplicationService extends IService<PurchaseApplication> {

    PurchaseApplicationVO createApplication(PurchaseApplicationCreateDTO dto);

    PurchaseApplicationVO updateApplication(Long id, PurchaseApplicationCreateDTO dto);

    void submit(Long id);

    void revoke(Long id);

    void delete(Long id);

    /** 审批中心终态回调（approved/rejected/withdrawn），ApprovalCallbackController 分发 */
    void onApprovalFinished(Long id, String instanceId, String status, String comment);
}
