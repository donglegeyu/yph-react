package com.material.server.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.material.server.annotation.RequirePerm;
import com.material.server.common.PageResult;
import com.material.server.common.Result;
import com.material.server.dto.PurchaseApplicationCreateDTO;
import com.material.server.entity.PurchaseApplication;
import com.material.server.entity.PurchaseApplicationAttachment;
import com.material.server.entity.PurchaseApplicationDetail;
import com.material.server.mapper.PurchaseApplicationAttachmentMapper;
import com.material.server.mapper.PurchaseApplicationDetailMapper;
import com.material.server.service.PurchaseApplicationService;
import com.material.server.vo.PurchaseApplicationVO;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** 常规采购申请（列表/详情/草稿/提交/撤回/删除） */
@RestController
@RequestMapping("/api/purchase-applications")
@RequiredArgsConstructor
public class PurchaseApplicationController {

    private final PurchaseApplicationService purchaseApplicationService;
    private final PurchaseApplicationDetailMapper detailMapper;
    private final PurchaseApplicationAttachmentMapper attachmentMapper;

    /** 分页查询：编号/名称/公司/部门/采购类型(模糊) 状态/采购模式(精确) 创建时间区间 */
    @GetMapping
    public Result<PageResult<PurchaseApplicationVO>> list(
            @RequestParam(defaultValue = "1") Integer pageNum,
            @RequestParam(defaultValue = "20") Integer pageSize,
            @RequestParam(required = false) String applicationNo,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String companyName,
            @RequestParam(required = false) String purchaseType,
            @RequestParam(required = false) String purchaseMode,
            @RequestParam(required = false) String departmentName,
            @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM-dd") LocalDate createTimeStart,
            @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM-dd") LocalDate createTimeEnd) {

        LambdaQueryWrapper<PurchaseApplication> query = new LambdaQueryWrapper<>();
        if (applicationNo != null && !applicationNo.isEmpty()) {
            query.like(PurchaseApplication::getApplicationNo, applicationNo);
        }
        if (name != null && !name.isEmpty()) {
            query.like(PurchaseApplication::getName, name);
        }
        if (status != null && !status.isEmpty()) {
            query.eq(PurchaseApplication::getStatus, status);
        }
        if (companyName != null && !companyName.isEmpty()) {
            query.like(PurchaseApplication::getCompanyName, companyName);
        }
        if (purchaseType != null && !purchaseType.isEmpty()) {
            query.like(PurchaseApplication::getPurchaseType, purchaseType);
        }
        if (purchaseMode != null && !purchaseMode.isEmpty()) {
            query.eq(PurchaseApplication::getPurchaseMode, purchaseMode);
        }
        if (departmentName != null && !departmentName.isEmpty()) {
            query.like(PurchaseApplication::getDepartmentName, departmentName);
        }
        if (createTimeStart != null) {
            query.ge(PurchaseApplication::getCreateTime, createTimeStart.atStartOfDay());
        }
        if (createTimeEnd != null) {
            query.le(PurchaseApplication::getCreateTime, createTimeEnd.plusDays(1).atStartOfDay());
        }
        query.orderByDesc(PurchaseApplication::getCreateTime);
        Page<PurchaseApplication> page = purchaseApplicationService.page(new Page<>(pageNum, pageSize), query);
        long total = purchaseApplicationService.count(query);
        List<PurchaseApplicationVO> list = page.getRecords().stream()
                .map(this::toVOWithoutChildren)
                .toList();
        return Result.success(PageResult.of(list, total, pageNum, pageSize));
    }

    @GetMapping("/{id}")
    public Result<PurchaseApplicationVO> detail(@PathVariable Long id) {
        PurchaseApplication entity = purchaseApplicationService.getById(id);
        if (entity == null) {
            return Result.error("申请单不存在: " + id);
        }
        PurchaseApplicationVO vo = toVOWithoutChildren(entity);
        LambdaQueryWrapper<PurchaseApplicationDetail> dq = new LambdaQueryWrapper<>();
        dq.eq(PurchaseApplicationDetail::getApplicationId, id).orderByAsc(PurchaseApplicationDetail::getSort);
        vo.setDetails(detailMapper.selectList(dq));
        LambdaQueryWrapper<PurchaseApplicationAttachment> aq = new LambdaQueryWrapper<>();
        aq.eq(PurchaseApplicationAttachment::getApplicationId, id).orderByAsc(PurchaseApplicationAttachment::getSort);
        vo.setAttachments(attachmentMapper.selectList(aq));
        return Result.success(vo);
    }

    @RequirePerm("api:purchase-application:create")
    @PostMapping
    public Result<PurchaseApplicationVO> create(@RequestBody PurchaseApplicationCreateDTO dto) {
        return Result.success(purchaseApplicationService.createApplication(dto));
    }

    @RequirePerm("api:purchase-application:update")
    @PutMapping("/{id}")
    public Result<PurchaseApplicationVO> update(@PathVariable Long id, @RequestBody PurchaseApplicationCreateDTO dto) {
        return Result.success(purchaseApplicationService.updateApplication(id, dto));
    }

    @RequirePerm("api:purchase-application:submit")
    @PutMapping("/{id}/submit")
    public Result<Void> submit(@PathVariable Long id) {
        purchaseApplicationService.submit(id);
        return Result.success(null);
    }

    @RequirePerm("api:purchase-application:revoke")
    @PutMapping("/{id}/revoke")
    public Result<Void> revoke(@PathVariable Long id) {
        purchaseApplicationService.revoke(id);
        return Result.success(null);
    }

    @RequirePerm("api:purchase-application:delete")
    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        purchaseApplicationService.delete(id);
        return Result.success(null);
    }

    private PurchaseApplicationVO toVOWithoutChildren(PurchaseApplication entity) {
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
        vo.setRejectReason(entity.getRejectReason());
        vo.setLastModifiedBy(entity.getLastModifiedBy());
        vo.setLastModifiedByAccount(entity.getLastModifiedByAccount());
        vo.setCreateTime(entity.getCreateTime());
        vo.setUpdateTime(entity.getUpdateTime());
        return vo;
    }
}
