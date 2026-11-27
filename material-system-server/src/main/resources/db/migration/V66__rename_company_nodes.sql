-- V66: 公司节点命名（用户指定第一组，第二组按同模式自拟）
-- 第一组：湖北省公司+武汉分公司、管道直饮水专业公司+管道直饮水宜昌分公司
-- 第二组：湖南省公司+长沙分公司、智慧水务专业公司+智慧水务襄阳分公司
-- 幂等：全部为按 dept_code 精确定位的 UPDATE，重复执行结果一致

-- 第一组（用户指定）
UPDATE sys_dept SET dept_name = '湖北省公司' WHERE dept_code = 'yph_province' AND deleted = 0;
UPDATE sys_dept SET dept_name = '武汉分公司' WHERE dept_code = 'yph_sub' AND deleted = 0;
UPDATE sys_dept SET dept_name = '管道直饮水专业公司' WHERE dept_code = 'yph_pro' AND deleted = 0;
UPDATE sys_dept SET dept_name = '管道直饮水宜昌分公司' WHERE dept_code = 'yph_pro_sub' AND deleted = 0;

-- 第二组（参照第一组模式命名）
UPDATE sys_dept SET dept_name = '湖南省公司' WHERE dept_code = 'yph_province2' AND deleted = 0;
UPDATE sys_dept SET dept_name = '长沙分公司' WHERE dept_code = 'yph_province2_sub' AND deleted = 0;
UPDATE sys_dept SET dept_name = '智慧水务专业公司' WHERE dept_code = 'yph_pro2' AND deleted = 0;
UPDATE sys_dept SET dept_name = '智慧水务襄阳分公司' WHERE dept_code = 'yph_pro2_sub' AND deleted = 0;
