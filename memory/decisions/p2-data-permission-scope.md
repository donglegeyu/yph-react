# D010：P2 数据权限首批范围与延后清单

> Last updated: 2026-11-19
> 背景：权限体系 P2（行条件注入）落地时，部分方案计划模块（采购订单/门店对账等）只有前端页面，后端数据表不存在。

## 决策

**先跑通有后端数据表的功能，无后端表的模块记录延后，后端表落地后再接入行条件注入。**

### 首批行条件注入范围（P2 实际落地）

| 表 | 数据量（2026-11-19） | 说明 |
|----|------|------|
| material_application | 6 | 材料申请 |
| construction_application | 5 | 施工申请 |

### 延后清单（无后端表，仅前端 mock 页面）

- 采购订单（purchase_order）——实体类存在但表未建
- 采购需求 / 采购合同 / 门店对账 / 发票 / 返利等采购域页面
- 后续任一模块后端表落地时，按 V47 模式补 domain_id/dept_id/create_by 三列 + 加入注入白名单

### 存量数据语义（D13 细化）

- 存量行**不回填**归属列（domain_id/dept_id/create_by 保持 NULL）
- 行条件注入对 NULL 归属列**跳过该条件**（保持存量可见性零影响）
- 新增数据由 MetaObjectHandler 自动填充归属列，渐进启用域边界/部门/本人过滤

### 例外规则语义（批次 4 补充）

- sys_data_rule.effect=ALLOW 放宽：最终条件 OR 规则条件（给规则命中的行开例外）
- sys_data_rule.effect=DENY 收紧：最终条件 AND 空值安全否定
- **DENY 否定必须写 `(col IS NULL OR col != v)`，不能写 `NOT (col = v)`**——SQL 三值逻辑下
  NOT UNKNOWN = UNKNOWN，会把归属列 NULL 的未归属行误杀（详见 memory/errors/sql-null-logic-not-trap.md）
- conditions JSON 支持键：domain_id_in / dept_id_in（数组）、create_by_eq（数值），多键 AND
- 组合顺序：域边界 AND MAIN 层 data_scope，然后 ALLOW（OR）/ DENY（AND）叠加

## 关联

- 方案文档 §14 决策 D10（sys_data_permission 空表 DROP）、D13（缺列跳过域边界）
- Flyway V44-V47
