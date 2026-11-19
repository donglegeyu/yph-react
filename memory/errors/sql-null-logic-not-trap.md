# SQL 三值逻辑坑：NOT (col = x) 会误杀 NULL 行

> Last updated: 2026-11-19

## 现象

P2 批次 4 数据权限 DENY 规则首版实现：可见侧用 `NOT (create_by = 999)` 收紧，
预演结果 visible=0——6 行 create_by 为 NULL 的存量数据全被隐藏。

## 根因（SQL 三值逻辑）

`create_by = 999` 对 NULL 行求值为 **NULL**（未知），`NOT NULL` 仍是 **NULL**，
`WHERE ... AND NULL` → 行被过滤。**NOT 不等于取反**：NULL 参与比较的结果是 UNKNOWN，
不是 FALSE。`IN` / `NOT IN` 同理（NOT IN 子查询含 NULL 时全表空结果）。

## 正确写法（空值安全否定）

要表达「不匹配规则的行仍可见」，逐叶子显式否定：

```sql
-- 错误：NULL 行被误杀
NOT (create_by = 999)

-- 正确：NULL 行可见
create_by IS NULL OR create_by != 999
```

## 项目落点

- `DataScopeServiceImpl.denyCond()`：DENY 叶子生成 `(col IS NULL OR col != v)`，禁止 NotExpression 包裹等值条件
- 所有 `col = x` 判断若出现在 NOT / OR 复合里，必须先想清楚该列 NULL 时的三值行为
- 数据权限行条件普遍带 `col IS NULL` 放行语义（D13 未归属规则），组合 NOT 时必然踩坑

## 关联

- memory/decisions/p2-data-permission-scope.md（D13 渐进启用语义）
