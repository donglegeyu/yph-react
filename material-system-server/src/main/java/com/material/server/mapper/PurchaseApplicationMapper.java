package com.material.server.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.material.server.entity.PurchaseApplication;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface PurchaseApplicationMapper extends BaseMapper<PurchaseApplication> {

    /**
     * 当日最大申请编号（含软删行）。
     * 原生 SQL 不走 MyBatis-Plus 逻辑删除过滤：编号生成必须计入已删单据，
     * 否则新单复用已删编号，软删时撞 uk_app_no_del 唯一索引（V73 已改为 del_key 方案兜底）。
     */
    @Select("SELECT MAX(application_no) FROM purchase_application " +
            "WHERE application_no LIKE CONCAT('CG', #{date}, '%')")
    String selectMaxApplicationNo(@Param("date") String date);
}
