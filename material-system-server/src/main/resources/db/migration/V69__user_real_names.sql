-- V67: 示例用户真实姓名拟真化
-- u_* 系列演示账号的 real_name 由角色占位文字（如「专业公司总经理」）改为真实感中文人名，
-- 使账号管理列表「真实姓名」列不再显示职务名。
-- 幂等：UPDATE 按 username 定位，重复执行结果一致；nickname / username 均不动（职称列语义不变）。

UPDATE sys_user SET real_name = '周建国' WHERE username = 'u_zong_cwzj'  AND deleted = 0;
UPDATE sys_user SET real_name = '吴志强' WHERE username = 'u_zong_cgfzr' AND deleted = 0;
UPDATE sys_user SET real_name = '林晓峰' WHERE username = 'u_zong_pljl'  AND deleted = 0;
UPDATE sys_user SET real_name = '徐文静' WHERE username = 'u_zong_zz'    AND deleted = 0;
UPDATE sys_user SET real_name = '陈国华' WHERE username = 'u_zong_zj'    AND deleted = 0;
UPDATE sys_user SET real_name = '赵永刚' WHERE username = 'u_zong_fgld'  AND deleted = 0;
UPDATE sys_user SET real_name = '王振华' WHERE username = 'u_dsz'        AND deleted = 0;
UPDATE sys_user SET real_name = '李明辉' WHERE username = 'u_pro_zjl'    AND deleted = 0;
UPDATE sys_user SET real_name = '张雅琴' WHERE username = 'u_pro_cwjl'   AND deleted = 0;
UPDATE sys_user SET real_name = '刘志远' WHERE username = 'u_pro_cgjl'   AND deleted = 0;
UPDATE sys_user SET real_name = '孙浩然' WHERE username = 'u_pro_cgbp'   AND deleted = 0;
UPDATE sys_user SET real_name = '郑凯文' WHERE username = 'u_prosub_zxjl' AND deleted = 0;
UPDATE sys_user SET real_name = '马丽娟' WHERE username = 'u_prosub_cwjl' AND deleted = 0;
UPDATE sys_user SET real_name = '冯建军' WHERE username = 'u_prov_zjl'   AND deleted = 0;
UPDATE sys_user SET real_name = '陈晓兰' WHERE username = 'u_prov_cwjl'  AND deleted = 0;
UPDATE sys_user SET real_name = '杨帆'   WHERE username = 'u_prov_bp'    AND deleted = 0;
UPDATE sys_user SET real_name = '高俊杰' WHERE username = 'u_sub_zxjl'   AND deleted = 0;
UPDATE sys_user SET real_name = '何雪梅' WHERE username = 'u_sub_cwjl'   AND deleted = 0;
UPDATE sys_user SET real_name = '李媛'   WHERE username = 'u_yg'         AND deleted = 0;
