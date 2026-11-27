package com.material.server.controller;

import com.material.server.common.Result;
import com.material.server.service.CraftsmanApplicationService;
import com.material.server.service.PurchaseApplicationService;
import com.material.server.service.SysAuthApplyService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 审批中心联动入口（服务间调用 + 审批绑定管理页数据源）。
 *
 * 1. 终态回调：审批实例到达终态（approved/rejected/withdrawn）时由 approval-server 回调，
 *    按 businessType 分发给对应业务处理器；当前处理工匠申请（craftsman_application）、
 *    权限申请（permission_application，P3 审批通过自动授权）。
 * 2. 业务类型白名单：审批绑定管理页新增绑定时，下拉展示本服务已注册回调处理器的业务类型。
 */
@RestController
@RequestMapping("/api/internal")
public class ApprovalCallbackController {

    private static final Logger log = LoggerFactory.getLogger(ApprovalCallbackController.class);

    public static final String BUSINESS_TYPE_CRAFTSMAN = "craftsman_application";
    public static final String BUSINESS_TYPE_PERMISSION = "permission_application";
    public static final String BUSINESS_TYPE_PURCHASE = "purchase_application";
    private static final String KEY_HEADER = "X-Callback-Key";

    /** 已注册回调处理器的业务类型清单（新增处理器时同步维护：type → 中文名） */
    private static final Map<String, String> REGISTERED_BUSINESS_TYPES = Map.of(
            BUSINESS_TYPE_CRAFTSMAN, "工匠申请",
            BUSINESS_TYPE_PERMISSION, "域申请",
            BUSINESS_TYPE_PURCHASE, "常规采购申请");

    /**
     * 各业务可用的表单字段清单（新增处理器时同步维护，key 与业务提交审批的 formData 对齐）。
     * 用途：申请标题模板可选字段 + 设计器「添加条件字段」的可选字段（仅原始类型，List/Map 不适合条件比较）。
     * 枚举型字段登记 options（编码格式：逗号分隔项、等号分隔值与标签，如 "self=自采,central=集采"），
     * 设计器配置分支比较值时按 options 出下拉选择，避免手输枚举值出错；自由文本字段不登记。
     * - 工匠申请：formData 为前端整包提交的 CraftsmanCreateDTO，此处登记适合做条件分支的原始字段；
     * - 域申请：formData 来自 SysAuthApplyServiceImpl（申请类型/目标域/申请理由/授权期限/deptName）；
     * - 常规采购申请：formData 来自 PurchaseApplicationServiceImpl.buildApprovalFormData（12 个原始字段，details 明细列表不登记）。
     */
    private static final Map<String, List<Map<String, String>>> BUSINESS_FORM_FIELDS = Map.of(
            BUSINESS_TYPE_CRAFTSMAN, List.of(
                    Map.of("key", "name", "label", "姓名"),
                    Map.of("key", "phone", "label", "手机号"),
                    Map.of("key", "userAccount", "label", "用户账号"),
                    Map.of("key", "email", "label", "邮箱"),
                    Map.of("key", "craftsmanCategory", "label", "工匠类别"),
                    Map.of("key", "craftsmanType", "label", "工匠类型"),
                    Map.of("key", "serviceProviderName", "label", "服务商名称")),
            BUSINESS_TYPE_PERMISSION, List.of(
                    Map.of("key", "申请类型", "label", "申请类型"),
                    Map.of("key", "目标域", "label", "目标域"),
                    Map.of("key", "申请理由", "label", "申请理由"),
                    Map.of("key", "授权期限", "label", "授权期限"),
                    Map.of("key", "deptName", "label", "申请部门")),
            BUSINESS_TYPE_PURCHASE, List.of(
                    Map.of("key", "name", "label", "采购申请名称"),
                    Map.of("key", "companyName", "label", "项目所属公司"),
                    Map.of("key", "departmentName", "label", "申请部门"),
                    Map.of("key", "purchaseMode", "label", "采购方式",
                            "options", "inquiry=询价采购,bidding=竞价采购,framework=框架协议,direct=直接采购"),
                    Map.of("key", "purchaseForm", "label", "采购形式",
                            "options", "self=自采,central=集采"),
                    Map.of("key", "purchaseType", "label", "采购类型"),
                    Map.of("key", "budgetType", "label", "预算类型",
                            "options", "in=预算内,out=预算外"),
                    Map.of("key", "budgetAmount", "label", "预算金额"),
                    Map.of("key", "expectDate", "label", "期望到货日期"),
                    Map.of("key", "receiveAddress", "label", "收货地址"),
                    Map.of("key", "detailAddress", "label", "详细地址"),
                    Map.of("key", "remark", "label", "业务备注")));

    private final CraftsmanApplicationService craftsmanApplicationService;
    private final SysAuthApplyService sysAuthApplyService;
    private final PurchaseApplicationService purchaseApplicationService;

    @Value("${app.approval.callback-key:internal-callback-key}")
    private String callbackKey;

    public ApprovalCallbackController(CraftsmanApplicationService craftsmanApplicationService,
                                      SysAuthApplyService sysAuthApplyService,
                                      PurchaseApplicationService purchaseApplicationService) {
        this.craftsmanApplicationService = craftsmanApplicationService;
        this.sysAuthApplyService = sysAuthApplyService;
        this.purchaseApplicationService = purchaseApplicationService;
    }

    /**
     * 已注册业务类型白名单（业务流程配置页新增绑定下拉用）：
     * [{value, label, fields: [{key, label}]}]，fields 为该业务表单中可用于申请标题模板的字段
     */
    /**
     * 「组织管理」虚拟来源的字段清单：对齐组织管理页面列表的列（节点名称/类型/身份标签/节点编码/负责人），
     * 实际取发起审批时 ApprovalService 注入的「发起人直属节点」组织属性运行时变量
     * （applicantDept* 系列），供设计器条件分支按发起人组织属性走向。
     * 非真实业务类型，不参与业务绑定（REGISTERED_BUSINESS_TYPES）；
     * 排序/状态/用户数列不登记（部门排序与人数不适合做审批条件）。
     */
    private static final List<Map<String, String>> ORG_PROFILE_FIELDS = List.of(
            Map.of("key", "applicantDeptName", "label", "节点名称"),
            Map.of("key", "applicantDeptType", "label", "类型",
                    "options", "COMPANY=公司,DEPARTMENT=部门"),
            Map.of("key", "applicantOrgLevel", "label", "身份标签",
                    "options", "GROUP=总公司,PRO=专业公司,PROVINCE=省公司,SUB=分子公司"),
            Map.of("key", "applicantDeptCode", "label", "节点编码"),
            Map.of("key", "applicantDeptLeaderName", "label", "负责人"));

    @GetMapping("/approval-business-types")
    public Result<List<Map<String, Object>>> registeredBusinessTypes() {
        List<Map<String, Object>> options = REGISTERED_BUSINESS_TYPES.entrySet().stream()
                .map(entry -> {
                    Map<String, Object> option = new LinkedHashMap<>();
                    option.put("value", entry.getKey());
                    option.put("label", entry.getValue());
                    option.put("fields", BUSINESS_FORM_FIELDS.getOrDefault(entry.getKey(), List.of()));
                    return option;
                })
                .collect(Collectors.toCollection(ArrayList::new));
        // 尾部追加「组织管理」虚拟来源（发起人直属节点组织属性），仅用于设计器条件字段挑选，不可用于业务绑定
        Map<String, Object> orgOption = new LinkedHashMap<>();
        orgOption.put("value", "org_profile");
        orgOption.put("label", "组织管理");
        orgOption.put("fields", ORG_PROFILE_FIELDS);
        options.add(orgOption);
        return Result.success(options);
    }

    @PostMapping("/approval-callback")
    public Result<Void> onApprovalFinished(@RequestHeader(value = KEY_HEADER, required = false) String key,
                                           @RequestBody Map<String, Object> body) {
        if (!callbackKey.equals(key)) {
            return Result.error(401, "无效的回调密钥");
        }
        String businessType = (String) body.get("businessType");
        Long businessId = body.get("businessId") == null ? null : ((Number) body.get("businessId")).longValue();
        String instanceId = (String) body.get("instanceId");
        String status = (String) body.get("status");
        String comment = (String) body.get("comment");

        log.info("收到审批终态回调 businessType={} businessId={} instanceId={} status={}",
                businessType, businessId, instanceId, status);
        if (BUSINESS_TYPE_CRAFTSMAN.equals(businessType)) {
            craftsmanApplicationService.onApprovalFinished(businessId, instanceId, status, comment);
        } else if (BUSINESS_TYPE_PERMISSION.equals(businessType)) {
            sysAuthApplyService.onApprovalFinished(businessId, instanceId, status, comment);
        } else if (BUSINESS_TYPE_PURCHASE.equals(businessType)) {
            purchaseApplicationService.onApprovalFinished(businessId, instanceId, status, comment);
        } else {
            log.warn("未知业务类型的审批回调，忽略 businessType={} instanceId={}", businessType, instanceId);
        }
        return Result.success();
    }
}
