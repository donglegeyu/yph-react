package com.material.approval.service;

import com.material.approval.auth.UserContext;
import com.material.approval.client.BusinessCallbackClient;
import com.material.approval.common.BizException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 业务流程绑定（审批绑定管理）：
 * 维护 business_type → 流程 key 的显式映射与审批模式，业务提交时据此判定三态。
 */
@Service
public class BusinessBindingService {

    /** 行为矩阵：未绑定/停用时 required 报错，optional 直通（由 ApprovalService 判定，这里只管 CRUD 与查询） */
    public record BindingRow(Long id, String businessType, String businessName, String processKey,
                             String approvalMode, boolean enabled, String remark, String entryPath,
                             String titleTemplate, Timestamp updateTime) {
    }

    /** 发起审批入口卡片：白名单 ∪ 绑定配置 + 我的进行中数量 */
    public record StartEntryVO(String businessType, String businessName, String processKey,
                               String approvalMode, boolean enabled, String entryPath,
                               long runningCount) {
    }

    private static final RowMapper<BindingRow> MAPPER = (rs, i) -> new BindingRow(
            rs.getLong("id"), rs.getString("business_type"), rs.getString("business_name"),
            rs.getString("process_key"), rs.getString("approval_mode"), rs.getInt("enabled") == 1,
            rs.getString("remark"), rs.getString("entry_path"), rs.getString("title_template"),
            rs.getTimestamp("update_time"));

    private final JdbcTemplate jdbcTemplate;
    private final BusinessCallbackClient callbackClient;

    public BusinessBindingService(JdbcTemplate jdbcTemplate, BusinessCallbackClient callbackClient) {
        this.jdbcTemplate = jdbcTemplate;
        this.callbackClient = callbackClient;
    }

    public List<BindingRow> list(String businessName, String businessType, String processKey,
                                 String approvalMode, Boolean enabled,
                                 String updateTimeFrom, String updateTimeTo) {
        StringBuilder where = new StringBuilder("1=1");
        List<Object> args = new ArrayList<>();
        if (StringUtils.hasText(businessName)) {
            where.append(" and business_name like ?");
            args.add("%" + businessName.trim() + "%");
        }
        if (StringUtils.hasText(businessType)) {
            where.append(" and business_type like ?");
            args.add("%" + businessType.trim() + "%");
        }
        if (StringUtils.hasText(processKey)) {
            where.append(" and process_key like ?");
            args.add("%" + processKey.trim() + "%");
        }
        if (StringUtils.hasText(approvalMode)) {
            where.append(" and approval_mode = ?");
            args.add(approvalMode.trim());
        }
        if (enabled != null) {
            where.append(" and enabled = ?");
            args.add(enabled ? 1 : 0);
        }
        if (StringUtils.hasText(updateTimeFrom)) {
            where.append(" and update_time >= ?");
            args.add(updateTimeFrom.trim() + " 00:00:00");
        }
        if (StringUtils.hasText(updateTimeTo)) {
            where.append(" and update_time <= ?");
            args.add(updateTimeTo.trim() + " 23:59:59");
        }
        return jdbcTemplate.query(
                "select * from appr_business_binding where " + where + " order by id asc",
                MAPPER, args.toArray());
    }

    public BindingRow getByType(String businessType) {
        List<BindingRow> rows = jdbcTemplate.query(
                "select * from appr_business_binding where business_type = ?", MAPPER, businessType);
        return rows.isEmpty() ? null : rows.get(0);
    }

    /**
     * 发起审批入口页聚合数据：白名单（主服务已注册回调的业务类型）∪ 绑定表配置，
     * 附当前用户按业务类型的进行中数量。白名单拉取失败时降级为仅返回绑定配置。
     */
    public List<StartEntryVO> startEntries() {
        Long userId = UserContext.require().userId();

        // 我的进行中数量：按业务类型分组
        Map<String, Long> runningByType = new LinkedHashMap<>();
        jdbcTemplate.query(
                "select business_type, count(*) c from appr_business_link "
                        + "where applicant_id = ? and status = 'running' group by business_type",
                rs -> {
                    runningByType.put(rs.getString("business_type"), rs.getLong("c"));
                }, userId);

        // 绑定配置按 business_type 索引（唯一）
        Map<String, BindingRow> bindings = new LinkedHashMap<>();
        for (BindingRow row : jdbcTemplate.query("select * from appr_business_binding", MAPPER)) {
            bindings.put(row.businessType(), row);
        }

        // 以白名单为骨架合并（白名单为空时降级用绑定配置），绑定表中的额外类型也纳入展示
        List<Map<String, String>> whitelist = callbackClient.fetchRegisteredBusinessTypes();
        Map<String, String> types = new LinkedHashMap<>();
        if (whitelist.isEmpty()) {
            bindings.forEach((type, row) -> types.put(type, row.businessName()));
        } else {
            whitelist.forEach(option -> types.put(option.get("value"), option.get("label")));
            bindings.keySet().stream()
                    .filter(type -> !types.containsKey(type))
                    .forEach(type -> types.put(type, bindings.get(type).businessName()));
        }

        List<StartEntryVO> entries = new ArrayList<>();
        types.forEach((type, label) -> {
            BindingRow row = bindings.get(type);
            entries.add(new StartEntryVO(
                    type,
                    row != null && StringUtils.hasText(row.businessName()) ? row.businessName() : label,
                    row == null ? null : row.processKey(),
                    row == null ? null : row.approvalMode(),
                    row != null && row.enabled(),
                    row == null ? null : row.entryPath(),
                    runningByType.getOrDefault(type, 0L)));
        });
        return entries;
    }

    /** 保存（新增或按 business_type 覆盖更新）。businessType 必须已注册回调处理器（白名单）。 */
    @Transactional
    public BindingRow save(Map<String, Object> body) {
        String businessType = trimToNull((String) body.get("businessType"));
        String businessName = trimToNull((String) body.get("businessName"));
        String processKey = trimToNull((String) body.get("processKey"));
        String approvalMode = trimToNull((String) body.get("approvalMode"));
        Boolean enabled = body.get("enabled") == null ? Boolean.TRUE : (Boolean) body.get("enabled");
        String remark = trimToNull((String) body.get("remark"));
        String entryPath = trimToNull((String) body.get("entryPath"));
        String titleTemplate = trimToNull((String) body.get("titleTemplate"));
        if (entryPath != null && !entryPath.startsWith("/")) {
            throw new BizException(400, "入口路径必须以前端路由前缀 / 开头");
        }

        if (businessType == null) {
            throw new BizException(400, "业务类型不能为空");
        }
        if (businessName == null) {
            throw new BizException(400, "业务名称不能为空");
        }
        if (!"required".equals(approvalMode) && !"optional".equals(approvalMode)) {
            throw new BizException(400, "审批模式只能是 required 或 optional");
        }
        if (processKey != null && !processKey.matches("[a-zA-Z][a-zA-Z0-9_]*")) {
            throw new BizException(400, "流程标识必须以字母开头，只能包含字母、数字、下划线");
        }

        BindingRow existing = getByType(businessType);
        if (existing == null) {
            jdbcTemplate.update(
                    "insert into appr_business_binding(business_type, business_name, process_key, approval_mode, "
                            + "enabled, remark, entry_path, title_template) values (?,?,?,?,?,?,?,?)",
                    businessType, businessName, processKey, approvalMode, enabled ? 1 : 0, remark, entryPath,
                    titleTemplate);
        } else {
            jdbcTemplate.update(
                    "update appr_business_binding set business_name = ?, process_key = ?, approval_mode = ?, "
                            + "enabled = ?, remark = ?, entry_path = ?, title_template = ? where id = ?",
                    businessName, processKey, approvalMode, enabled ? 1 : 0, remark, entryPath, titleTemplate,
                    existing.id());
        }
        return getByType(businessType);
    }

    @Transactional
    public void updateEnabled(Long id, boolean enabled) {
        int updated = jdbcTemplate.update(
                "update appr_business_binding set enabled = ? where id = ?", enabled ? 1 : 0, id);
        if (updated == 0) {
            throw new BizException(404, "绑定记录不存在");
        }
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
