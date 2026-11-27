-- V64: 组织名称精简（用户管理页左树展示优化）
-- 1) 公司改名：壹品慧公司→壹品慧集团、湖北省公司→省公司、管道直饮水科技公司→专业公司
-- 2) 分子公司改名：武汉分子公司→省-分子公司、管道直饮水科技公司宜昌公司→专-分子公司
-- 3) 本部去公司名前缀：所有「XX本部」→「本部」
-- 4) 职能部门去公司名前缀：「XX财务部/采购部/采购BP部」→「财务部/采购部/采购BP部」
-- 幂等：全部为按 dept_code 精确定位的 UPDATE，重复执行结果一致；dept_code 全程不变

-- 1. 公司节点改名
UPDATE sys_dept SET dept_name = '壹品慧集团' WHERE dept_code = 'yph_hq' AND deleted = 0;
UPDATE sys_dept SET dept_name = '省公司' WHERE dept_code = 'yph_province' AND deleted = 0;
UPDATE sys_dept SET dept_name = '专业公司' WHERE dept_code = 'yph_pro' AND deleted = 0;

-- 2. 分子公司改名
UPDATE sys_dept SET dept_name = '省-分子公司' WHERE dept_code = 'yph_sub' AND deleted = 0;
UPDATE sys_dept SET dept_name = '专-分子公司' WHERE dept_code = 'yph_pro_sub' AND deleted = 0;

-- 3. 本部去公司名前缀（壹品慧集团/省公司/省-分子公司/专业公司/专-分子公司）
UPDATE sys_dept SET dept_name = '本部' WHERE dept_code = 'yph_hq_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '本部' WHERE dept_code = 'yph_province_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '本部' WHERE dept_code = 'yph_sub_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '本部' WHERE dept_code = 'yph_pro_main' AND deleted = 0;
UPDATE sys_dept SET dept_name = '本部' WHERE dept_code = 'yph_pro_sub_main' AND deleted = 0;

-- 4. 职能部门去公司名前缀
-- 省公司本部下
UPDATE sys_dept SET dept_name = '财务部' WHERE dept_code = 'yph_province_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '采购BP部' WHERE dept_code = 'yph_province_bp' AND deleted = 0;
-- 省-分子公司（原武汉分子公司）本部下
UPDATE sys_dept SET dept_name = '财务部' WHERE dept_code = 'yph_sub_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '采购BP部' WHERE dept_code = 'wuhan_sub_bp' AND deleted = 0;
-- 专业公司本部下
UPDATE sys_dept SET dept_name = '财务部' WHERE dept_code = 'yph_pro_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '采购部' WHERE dept_code = 'yph_pro_purchase' AND deleted = 0;
UPDATE sys_dept SET dept_name = '采购BP部' WHERE dept_code = 'yph_pro_bp' AND deleted = 0;
-- 专-分子公司（原宜昌公司）本部下
UPDATE sys_dept SET dept_name = '财务部' WHERE dept_code = 'yph_pro_sub_finance' AND deleted = 0;
UPDATE sys_dept SET dept_name = '采购部' WHERE dept_code = 'yichang_purchase' AND deleted = 0;
UPDATE sys_dept SET dept_name = '采购BP部' WHERE dept_code = 'yichang_bp' AND deleted = 0;
