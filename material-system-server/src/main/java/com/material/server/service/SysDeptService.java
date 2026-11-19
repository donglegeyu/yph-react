package com.material.server.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.material.server.entity.SysDept;

import java.util.List;
import java.util.Map;

public interface SysDeptService extends IService<SysDept> {

    List<SysDept> listTree(String deptName, Integer status);

    SysDept create(SysDept dept);

    void update(Long id, SysDept dept);

    void updateStatus(Long id, Integer status);

    void removeWithCheck(Long id);

    /**
     * P4 组织架构审批：查询用户部门链（本人部门 → 根，level 从 1 起）。
     * 含各级 leaderUserId，负责人为空的部门照样入链（解析侧跳过）。
     * 用户无部门/部门不存在时返回空链。
     */
    List<Map<String, Object>> getDeptChain(Long userId);
}
