package com.material.approval.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.material.approval.common.BizException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 宜搭式流程设计器 JSON → BPMN 2.0 XML（含 DI 图形信息）。
 * 节点类型：start / approve / cc / condition / end。
 * 布局：主干纵向居中排列；条件分支按分支顺序横向展开成列，汇合网关后回到主干。
 * 审批节点：或签 = candidateUsers 静态串；会签 = 并行多实例（运行时注入 approverList_{nodeId}）；
 *          指定角色 = 运行时沿申请人部门链解析持有者（orgResolver.roleAt/roleChain）。
 * 条件分支：amount 字段比较表达式，最后一支为默认流（无条件）。
 */
public final class BpmnGenerator {

    private BpmnGenerator() {
    }

    private static final Pattern NODE_ID = Pattern.compile("^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$");
    private static final Set<String> OPS = Set.of(">", ">=", "<", "<=", "==", "in");

    private static final int NODE_W = 180;
    private static final int NODE_H = 64;
    private static final int EVENT_SIZE = 36;
    private static final int GATEWAY_SIZE = 40;
    private static final int V_GAP = 60;    // 纵向相邻元素间隙
    private static final int COL_W = 220;   // 条件分支列宽
    private static final int TRUNK_X = 420; // 主干中心线 x

    /** 生成入口：先结构校验（不通过抛 400），再拼 XML */
    public static String generate(String processKey, String displayName, JsonNode doc) {
        List<String> errors = new ArrayList<>();
        validateDoc(doc, errors);
        if (!errors.isEmpty()) {
            throw new BizException(400, "流程结构校验未通过：" + String.join("；", errors));
        }
        Ctx ctx = new Ctx();
        generateList(doc.get("nodes"), TRUNK_X, 80, ctx);
        return render(processKey, displayName == null ? "" : displayName, ctx);
    }

    // ---------------- 校验 ----------------

    private static void validateDoc(JsonNode doc, List<String> errors) {
        JsonNode nodes = doc == null ? null : doc.get("nodes");
        if (nodes == null || !nodes.isArray() || nodes.isEmpty()) {
            errors.add("流程节点为空");
            return;
        }
        if (!"start".equals(nodes.get(0).path("type").asText())) {
            errors.add("第一个节点必须是开始节点");
        }
        if (!"end".equals(nodes.get(nodes.size() - 1).path("type").asText())) {
            errors.add("最后一个节点必须是结束节点");
        }
        int starts = 0;
        int ends = 0;
        for (JsonNode node : nodes) {
            String type = node.path("type").asText();
            if ("start".equals(type)) {
                starts++;
            }
            if ("end".equals(type)) {
                ends++;
            }
        }
        if (starts != 1) {
            errors.add("开始节点数量必须为 1");
        }
        if (ends != 1) {
            errors.add("结束节点数量必须为 1");
        }
        validateList(nodes, errors, new HashSet<>());
    }

    private static void validateList(JsonNode nodes, List<String> errors, Set<String> usedIds) {
        for (JsonNode node : nodes) {
            String id = node.path("id").asText("");
            String type = node.path("type").asText();
            String name = node.path("name").asText("");
            String label = name.isBlank() ? id : name;
            if (id.isEmpty() || !NODE_ID.matcher(id).matches()) {
                errors.add("节点标识无效：" + (id.isEmpty() ? "(空)" : id));
            } else if (!usedIds.add(id)) {
                errors.add("节点标识重复：" + id);
            }
            if (name.isBlank()) {
                errors.add("节点「" + label + "」名称不能为空");
            }
            switch (type) {
                case "approve" -> {
                    String assigneeType = node.path("assigneeType").asText("member");
                    switch (assigneeType) {
                        case "role" -> {
                            if (node.path("roleCode").asText("").isBlank()) {
                                errors.add("审批节点「" + label + "」未指定角色");
                            }
                        }
                        case "dept_leader" -> validateOrgFallback(node, label, errors);
                        case "multi" -> {
                            // 多来源会审：approvers 数组（部门负责人/角色/指定成员混合来源）
                            JsonNode approvers = node.get("approvers");
                            if (approvers == null || !approvers.isArray() || approvers.isEmpty()) {
                                errors.add("审批节点「" + label + "」未配置多来源审批人（approvers）");
                            } else {
                                for (int a = 0; a < approvers.size(); a++) {
                                    JsonNode ap = approvers.get(a);
                                    switch (ap.path("source").asText("")) {
                                        case "dept_leader" -> { /* 部门负责人无附加配置 */ }
                                        case "role" -> {
                                            if (ap.path("roleCode").asText("").isBlank()) {
                                                errors.add("审批节点「" + label + "」第 " + (a + 1) + " 个来源未指定角色");
                                            }
                                        }
                                        case "member" -> {
                                            JsonNode ids = ap.get("assigneeIds");
                                            if (ids == null || !ids.isArray() || ids.isEmpty()) {
                                                errors.add("审批节点「" + label + "」第 " + (a + 1) + " 个来源未指定成员");
                                            }
                                        }
                                        default -> errors.add("审批节点「" + label + "」第 " + (a + 1)
                                                + " 个来源无效：" + ap.path("source").asText(""));
                                    }
                                }
                            }
                        }
                        case "leader_chain" -> {
                            JsonNode leaderLevel = node.get("leaderLevel");
                            if (leaderLevel == null || !leaderLevel.isNumber() || leaderLevel.asInt() < 1
                                    || leaderLevel.asInt() > 20) {
                                errors.add("审批节点「" + label + "」主管级别必须是 1-20 的整数");
                            }
                            validateOrgFallback(node, label, errors);
                        }
                        default -> {
                            JsonNode assigneeIds = node.get("assigneeIds");
                            if (assigneeIds == null || !assigneeIds.isArray() || assigneeIds.isEmpty()) {
                                errors.add("审批节点「" + label + "」未指定审批人");
                            }
                        }
                    }
                    String mode = node.path("mode").asText("any");
                    if (!"any".equals(mode) && !"all".equals(mode)) {
                        errors.add("审批节点「" + label + "」审批方式无效");
                    }
                    JsonNode timeoutHours = node.get("timeoutHours");
                    if (timeoutHours != null && !timeoutHours.isNull()
                            && (!timeoutHours.isNumber() || timeoutHours.asDouble() <= 0)) {
                        errors.add("审批节点「" + label + "」超时时限必须是正数（小时）");
                    }
                }
                case "cc" -> {
                    // 抄送人一期不强制校验
                }
                case "condition" -> {
                    JsonNode branches = node.get("branches");
                    if (branches == null || !branches.isArray() || branches.size() < 2) {
                        errors.add("条件节点「" + label + "」至少需要 2 个分支");
                        break;
                    }
                    // 条件字段挂在节点级（新结构）；旧数据存在分支级 field，取其兜底
                    String condField = node.path("field").asText("");
                    if (condField.isBlank()) {
                        condField = branches.get(0).path("field").asText("amount");
                    }
                    if (condField.isBlank()) condField = "amount";
                    Set<Integer> priorities = new HashSet<>();
                    for (int k = 0; k < branches.size(); k++) {
                        JsonNode br = branches.get(k);
                        String brName = br.path("name").asText("");
                        JsonNode brNodes = br.get("nodes");
                        if (brNodes == null || !brNodes.isArray() || brNodes.isEmpty()) {
                            errors.add("分支「" + brName + "」内容为空");
                        }
                        if (k < branches.size() - 1) {
                            String op = br.path("op").asText("");
                            JsonNode value = br.path("value");
                            if (!OPS.contains(op) || value == null || value.isNull()) {
                                errors.add("分支「" + brName + "」缺少条件表达式");
                            } else if ("in".equals(op)) {
                                // 属于：值必须是至少含一个非空项的数组（一个分支归组多个同类取值）
                                if (!value.isArray() || value.isEmpty() || value.get(0).isNull()
                                        || value.get(0).asText("").isBlank()) {
                                    errors.add("分支「" + brName + "」属于条件需要至少一个值");
                                }
                            } else if (!value.isNumber() && value.asText("").isBlank()) {
                                errors.add("分支「" + brName + "」缺少条件表达式");
                            }
                        }
                        if (!priorities.add(br.path("priority").asInt(0))) {
                            errors.add("分支「" + brName + "」优先级重复");
                        }
                        if (brNodes != null && brNodes.isArray() && !brNodes.isEmpty()) {
                            for (JsonNode inner : brNodes) {
                                String innerType = inner.path("type").asText();
                                if ("start".equals(innerType) || "end".equals(innerType)) {
                                    errors.add("分支「" + brName + "」内不允许开始/结束节点");
                                }
                            }
                            validateList(brNodes, errors, usedIds);
                        }
                    }
                }
                case "start", "end" -> {
                }
                default -> errors.add("未知节点类型：" + type);
            }
        }
    }

    // ---------------- 布局与元素生成 ----------------

    private static final class Ctx {
        final List<ElementDef> elements = new ArrayList<>();
        final List<FlowSpec> flows = new ArrayList<>();
        final List<Shape> shapes = new ArrayList<>();
        final List<Edge> edges = new ArrayList<>();
        int flowSeq = 0;
    }

    /** 元素定义；defaultFlowId 仅互斥网关使用，渲染时注入 flowable:default */
    private static final class ElementDef {
        final String xml;
        String defaultFlowId;

        ElementDef(String xml) {
            this.xml = xml;
        }
    }

    private record FlowSpec(String id, String source, String target, String condition) {
    }

    private record Shape(String elementId, int x, int y, int w, int h) {
    }

    private record Edge(String flowId, List<int[]> points) {
    }

    /** 一段节点序列的生成结果：入口元素 id / 出口元素 id / 出口中心 x / 序列底部 y */
    private record Seg(String entryId, String exitId, int exitCx, int bottomY) {
    }

    private record ConditionResult(String entryId, String exitId, int bottomY) {
    }

    /** 生成一段同列节点（主干或分支），返回入口/出口信息 */
    private static Seg generateList(JsonNode nodes, int cx, int yTop, Ctx ctx) {
        if (nodes == null || !nodes.isArray() || nodes.isEmpty()) {
            throw new BizException(400, "流程节点序列为空");
        }
        String entryId = null;
        String cur = null;
        int curBottom = yTop;
        for (JsonNode node : nodes) {
            String id = node.path("id").asText();
            String type = node.path("type").asText();
            int top = cur == null ? yTop : curBottom + V_GAP;
            String in;
            String out;
            int bottom;
            switch (type) {
                case "start", "end" -> {
                    addEvent(ctx, node, cx, top);
                    in = id;
                    out = id;
                    bottom = top + EVENT_SIZE;
                }
                case "approve" -> {
                    addUserTask(ctx, node, cx, top);
                    in = id;
                    out = id;
                    bottom = top + NODE_H;
                }
                case "cc" -> {
                    addCcTask(ctx, node, cx, top);
                    in = id;
                    out = id;
                    bottom = top + NODE_H;
                }
                case "condition" -> {
                    ConditionResult r = addCondition(ctx, node, cx, top);
                    in = r.entryId();
                    out = r.exitId();
                    bottom = r.bottomY();
                }
                default -> throw new BizException(400, "未知节点类型：" + type);
            }
            if (cur != null) {
                link(ctx, cur, in, cx, curBottom, cx, top, null);
            }
            if (entryId == null) {
                entryId = in;
            }
            cur = out;
            curBottom = bottom;
        }
        return new Seg(entryId, cur, cx, curBottom);
    }

    private static void addEvent(Ctx ctx, JsonNode node, int cx, int top) {
        String id = node.path("id").asText();
        String name = node.path("name").asText("");
        String tag = "start".equals(node.path("type").asText()) ? "startEvent" : "endEvent";
        ctx.elements.add(new ElementDef("<" + tag + " id=\"" + id + "\" name=\"" + esc(name) + "\"/>"));
        ctx.shapes.add(new Shape(id, cx - EVENT_SIZE / 2, top, EVENT_SIZE, EVENT_SIZE));
    }

    private static void addUserTask(Ctx ctx, JsonNode node, int cx, int top) {
        String id = node.path("id").asText();
        String name = node.path("name").asText("");
        String assigneeType = node.path("assigneeType").asText("member");
        String mode = node.path("mode").asText("any");
        String xml;
        if ("role".equals(assigneeType)) {
            // role-in-org 改造：指定角色不再编译 candidateGroups（全局组），改为运行时沿申请人
            // 部门链解析持有者（V56 约定：沿链向上第一个命中节点，部门挂角色或成员持全局角色）
            String roleCode = node.path("roleCode").asText();
            String fallback = node.path("fallback").asText("escalate");
            String fallbackUsers = joinFallbackUsers(node);
            if ("all".equals(mode)) {
                // 会签：并行多实例，collection 由 orgResolver 沿链解析角色持有者
                xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                        + " flowable:assignee=\"${assignee}\">\n"
                        + "        <multiInstanceLoopCharacteristics isSequential=\"false\"\n"
                        + "            flowable:collection=\"${orgResolver.roleChain(execution, '" + esc(roleCode)
                        + "', '" + esc(fallback) + "', '" + fallbackUsers + "')}\" flowable:elementVariable=\"assignee\">\n"
                        + "          <completionCondition>${nrOfCompletedInstances == nrOfInstances}</completionCondition>\n"
                        + "        </multiInstanceLoopCharacteristics>\n"
                        + "      </userTask>";
            } else {
                xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                        + rolePassSkipAttr(fallback, roleCode)
                        + " flowable:candidateUsers=\"${orgResolver.roleAt(execution, '" + esc(roleCode)
                        + "', '" + esc(fallback) + "', '" + fallbackUsers + "')}\"/>";
            }
        } else if ("multi".equals(assigneeType)) {
            // 多来源会审（采购权责手册）：approvers 数组混合「部门负责人/角色/指定成员」，
            // 编译为规格串 dl / r:ROLE / u:ID（逗号分隔），运行时 orgResolver 合并解析去重
            String spec = multiSpec(node);
            if ("all".equals(mode)) {
                // 会审：并行多实例，collection 由 orgResolver 合并解析各来源
                xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                        + " flowable:assignee=\"${assignee}\">\n"
                        + "        <multiInstanceLoopCharacteristics isSequential=\"false\"\n"
                        + "            flowable:collection=\"${orgResolver.multiChain(execution, '" + spec
                        + "')}\" flowable:elementVariable=\"assignee\">\n"
                        + "          <completionCondition>${nrOfCompletedInstances == nrOfInstances}</completionCondition>\n"
                        + "        </multiInstanceLoopCharacteristics>\n"
                        + "      </userTask>";
            } else {
                // 或审：各来源解析结果并集作为 candidateUsers
                xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                        + " flowable:candidateUsers=\"${orgResolver.multiAt(execution, '" + spec + "')}\"/>";
            }
        } else if ("dept_leader".equals(assigneeType)) {
            // P4 组织架构审批：直属主管（部门负责人），运行时 orgResolver 按部门链解析；
            // 单人节点无会签语义，忽略 mode 按或签编译
            String fallback = node.path("fallback").asText("escalate");
            String fallbackUsers = joinFallbackUsers(node);
            xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                    + passSkipAttr(fallback, 1)
                    + " flowable:candidateUsers=\"${orgResolver.directLeader(execution, '"
                    + esc(fallback) + "', '" + fallbackUsers + "')}\"/>";
        } else if ("leader_chain".equals(assigneeType)) {
            // P4 组织架构审批：连续多级主管第 N 级；leaderLevel 由校验保证 >=1
            int level = Math.max(1, node.path("leaderLevel").asInt(1));
            String fallback = node.path("fallback").asText("escalate");
            String fallbackUsers = joinFallbackUsers(node);
            if ("all".equals(mode)) {
                // 会签：并行多实例，collection 由 orgResolver 按部门链运行时解析
                xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                        + passSkipAttr(fallback, level)
                        + " flowable:assignee=\"${assignee}\">\n"
                        + "        <multiInstanceLoopCharacteristics isSequential=\"false\"\n"
                        + "            flowable:collection=\"${orgResolver.leaderChain(execution, " + level
                        + ", '" + esc(fallback) + "', '" + fallbackUsers + "')}\" flowable:elementVariable=\"assignee\">\n"
                        + "          <completionCondition>${nrOfCompletedInstances == nrOfInstances}</completionCondition>\n"
                        + "        </multiInstanceLoopCharacteristics>\n"
                        + "      </userTask>";
            } else {
                xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\""
                        + passSkipAttr(fallback, level)
                        + " flowable:candidateUsers=\"${orgResolver.leaderAt(execution, " + level
                        + ", '" + esc(fallback) + "', '" + fallbackUsers + "')}\"/>";
            }
        } else if ("all".equals(mode)) {
            // 会签：并行多实例，运行时注入 approverList_{nodeId}（List<String> 审批人ID）
            xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\" flowable:assignee=\"${assignee}\">\n"
                    + "        <multiInstanceLoopCharacteristics isSequential=\"false\"\n"
                    + "            flowable:collection=\"${approverList_" + id + "}\" flowable:elementVariable=\"assignee\">\n"
                    + "          <completionCondition>${nrOfCompletedInstances == nrOfInstances}</completionCondition>\n"
                    + "        </multiInstanceLoopCharacteristics>\n"
                    + "      </userTask>";
        } else {
            // 或签：静态候选串，任一审批人可认领处理
            StringBuilder users = new StringBuilder();
            for (JsonNode uid : node.path("assigneeIds")) {
                if (users.length() > 0) {
                    users.append(',');
                }
                users.append(uid.asText());
            }
            xml = "<userTask id=\"" + id + "\" name=\"" + esc(name) + "\" flowable:candidateUsers=\"" + esc(users.toString()) + "\"/>";
        }
        ctx.elements.add(new ElementDef(xml));
        ctx.shapes.add(new Shape(id, cx - NODE_W / 2, top, NODE_W, NODE_H));
    }

    /** approvers 数组 → 运行时解析规格串：dl(部门负责人)/r:角色code/u:成员id（逗号分隔，member 逐 id 拆项） */
    private static String multiSpec(JsonNode node) {
        StringBuilder spec = new StringBuilder();
        for (JsonNode ap : node.path("approvers")) {
            String source = ap.path("source").asText("");
            String item = null;
            if ("dept_leader".equals(source)) {
                item = "dl";
            } else if ("role".equals(source)) {
                String roleCode = ap.path("roleCode").asText("").trim();
                if (!roleCode.isBlank()) {
                    item = "r:" + roleCode;
                }
            } else if ("member".equals(source)) {
                JsonNode ids = ap.get("assigneeIds");
                if (ids != null && ids.isArray()) {
                    for (JsonNode uid : ids) {
                        if (spec.length() > 0) {
                            spec.append(',');
                        }
                        spec.append("u:").append(uid.asText());
                    }
                }
            }
            if (item != null) {
                if (spec.length() > 0) {
                    spec.append(',');
                }
                spec.append(item);
            }
        }
        return esc(spec.toString());
    }

    /** P4：组织架构节点兜底规则校验（escalate/transfer/pass；transfer 必须指定转交人） */
    private static void validateOrgFallback(JsonNode node, String label, List<String> errors) {
        String fallback = node.path("fallback").asText("escalate");
        switch (fallback) {
            case "escalate", "pass" -> { /* 无附加要求 */ }
            case "transfer" -> {
                JsonNode fallbackUserIds = node.get("fallbackUserIds");
                if (fallbackUserIds == null || !fallbackUserIds.isArray() || fallbackUserIds.isEmpty()) {
                    errors.add("审批节点「" + label + "」兜底规则为转交时必须指定转交人");
                }
            }
            default -> errors.add("审批节点「" + label + "」兜底规则无效");
        }
    }

    private static void addCcTask(Ctx ctx, JsonNode node, int cx, int top) {
        String id = node.path("id").asText();
        String name = node.path("name").asText("");
        // 抄送节点一期为占位 serviceTask（no-op），实际抄送动作后续接监听
        ctx.elements.add(new ElementDef(
                "<serviceTask id=\"" + id + "\" name=\"" + esc(name) + "\" flowable:expression=\"${true}\"/>"));
        ctx.shapes.add(new Shape(id, cx - NODE_W / 2, top, NODE_W, NODE_H));
    }

    /** P4：兜底规则 fallback=pass 时编译 skipExpression，链上负责人不足时该任务自动通过 */
    private static String passSkipAttr(String fallback, int level) {
        return "pass".equals(fallback)
                ? " flowable:skipExpression=\"${orgResolver.shouldPass(execution, " + level + ")}\""
                : "";
    }

    /** role-in-org：role 节点 pass 兜底编译 skipExpression，链上无角色持有者时自动通过 */
    private static String rolePassSkipAttr(String fallback, String roleCode) {
        return "pass".equals(fallback)
                ? " flowable:skipExpression=\"${orgResolver.roleShouldPass(execution, '" + esc(roleCode) + "')}\""
                : "";
    }

    /** P4：兜底转交人 id 串（仅数字与逗号，表达式单引号内安全） */
    private static String joinFallbackUsers(JsonNode node) {
        StringBuilder users = new StringBuilder();
        for (JsonNode uid : node.path("fallbackUserIds")) {
            if (users.length() > 0) {
                users.append(',');
            }
            users.append(uid.asText());
        }
        return users.toString();
    }

    private static ConditionResult addCondition(Ctx ctx, JsonNode node, int cx, int top) {
        String id = node.path("id").asText();
        String name = node.path("name").asText("");
        JsonNode branches = node.path("branches");
        int n = branches.size();

        String gwId = id + "_split";
        ElementDef gwDef = new ElementDef(
                "<exclusiveGateway id=\"" + gwId + "\" name=\"" + esc(name) + "\"/>");
        ctx.elements.add(gwDef);
        ctx.shapes.add(new Shape(gwId, cx - GATEWAY_SIZE / 2, top, GATEWAY_SIZE, GATEWAY_SIZE));
        int gwBottom = top + GATEWAY_SIZE;
        int branchTop = gwBottom + 80;

        List<Seg> segs = new ArrayList<>();
        int maxBottom = 0;
        String defaultFlowId = null;
        for (int k = 0; k < n; k++) {
            JsonNode br = branches.get(k);
            int bcx = (int) Math.round(cx + (k - (n - 1) / 2.0) * COL_W);
            Seg seg = generateList(br.get("nodes"), bcx, branchTop, ctx);
            segs.add(seg);
            boolean isLast = k == n - 1;
            String cond = isLast ? null : buildConditionExpression(node, br);
            String fid = link(ctx, gwId, seg.entryId(), cx, gwBottom, bcx, branchTop, cond);
            if (isLast) {
                defaultFlowId = fid;
            }
            maxBottom = Math.max(maxBottom, seg.bottomY());
        }

        int mergeTop = maxBottom + 80;
        String mgId = id + "_merge";
        ctx.elements.add(new ElementDef("<exclusiveGateway id=\"" + mgId + "\" name=\"合并\"/>"));
        ctx.shapes.add(new Shape(mgId, cx - GATEWAY_SIZE / 2, mergeTop, GATEWAY_SIZE, GATEWAY_SIZE));
        for (Seg seg : segs) {
            link(ctx, seg.exitId(), mgId, seg.exitCx(), seg.bottomY(), cx, mergeTop, null);
        }
        gwDef.defaultFlowId = defaultFlowId;
        return new ConditionResult(gwId, mgId, mergeTop + GATEWAY_SIZE);
    }

    /**
     * 分支条件表达式：${field op value}。
     * field 取节点级 field（新结构，全部分支共用），缺省回退分支级 field，最终缺省 amount（兼容旧版仅金额条件）；
     * 布尔值转 true/false，字符串值加单引号，其余裸写（数值/变量名）。
     * op=in（属于）时值为数组，展开为等价的 or 链：${field == 'a' || field == 'b'}（UEL 无 in 操作符）。
     */
    private static String buildConditionExpression(JsonNode node, JsonNode br) {
        String field = node.path("field").asText("");
        if (field.isBlank()) field = br.path("field").asText("amount");
        if (field.isBlank()) field = "amount";
        String op = br.path("op").asText();
        JsonNode value = br.path("value");
        if ("in".equals(op) && value.isArray()) {
            List<String> parts = new ArrayList<>();
            for (JsonNode item : value) {
                if (item == null || item.isNull()) continue;
                parts.add(field + " == " + literalExpr(item));
            }
            if (!parts.isEmpty()) {
                return "${" + String.join(" || ", parts) + "}";
            }
        }
        // 脏数据兜底：in 但值不是数组时退化为单值相等比较
        if ("in".equals(op)) op = "==";
        return "${" + field + " " + op + " " + literalExpr(value) + "}";
    }

    /** UEL 字面量：布尔转 true/false，数值裸写，纯数字字符串裸写（兼容旧数据数值语义），其余字符串加单引号转义 */
    private static String literalExpr(JsonNode value) {
        if (value.isBoolean()) {
            return String.valueOf(value.asBoolean());
        }
        if (value.isNumber()) {
            return value.asText();
        }
        String raw = value.asText("");
        if (raw.isEmpty() || raw.matches("\\d+(\\.\\d+)?")) {
            return raw;
        }
        return "'" + raw.replace("'", "\\'") + "'";
    }

    /** 连接两个元素：生成 sequenceFlow（可带条件）+ DI 折线；返回 flow id */
    private static String link(Ctx ctx, String source, String target,                               int sx, int syBottom, int tx, int tyTop, String condition) {
        if (source == null || target == null || source.equals(target)) {
            return null;
        }
        String fid = "flow" + (++ctx.flowSeq);
        ctx.flows.add(new FlowSpec(fid, source, target, condition));
        List<int[]> pts = new ArrayList<>();
        if (sx == tx) {
            pts.add(new int[]{sx, syBottom});
            pts.add(new int[]{tx, tyTop});
        } else {
            int midY = syBottom + Math.max(30, (tyTop - syBottom) / 2);
            pts.add(new int[]{sx, syBottom});
            pts.add(new int[]{sx, midY});
            pts.add(new int[]{tx, midY});
            pts.add(new int[]{tx, tyTop});
        }
        ctx.edges.add(new Edge(fid, pts));
        return fid;
    }

    // ---------------- XML 渲染 ----------------

    private static String render(String processKey, String displayName, Ctx ctx) {
        StringBuilder body = new StringBuilder();
        for (ElementDef e : ctx.elements) {
            String xml = e.xml;
            if (e.defaultFlowId != null) {
                xml = xml.replace("<exclusiveGateway ",
                        "<exclusiveGateway flowable:default=\"" + e.defaultFlowId + "\" ");
            }
            body.append("    ").append(xml).append('\n');
        }
        for (FlowSpec f : ctx.flows) {
            body.append("    <sequenceFlow id=\"").append(f.id())
                    .append("\" sourceRef=\"").append(f.source())
                    .append("\" targetRef=\"").append(f.target()).append("\">");
            if (f.condition() != null) {
                body.append('\n')
                        .append("      <conditionExpression xsi:type=\"tFormalExpression\"><![CDATA[")
                        .append(f.condition()).append("]]></conditionExpression>\n").append("    ");
            }
            body.append("</sequenceFlow>\n");
        }

        StringBuilder di = new StringBuilder();
        di.append("  <bpmndi:BPMNDiagram id=\"BPMNDiagram_").append(esc(processKey)).append("\">\n");
        di.append("    <bpmndi:BPMNPlane id=\"BPMNPlane_").append(esc(processKey))
                .append("\" bpmnElement=\"").append(esc(processKey)).append("\">\n");
        for (Shape s : ctx.shapes) {
            di.append("      <bpmndi:BPMNShape id=\"").append(s.elementId()).append("_sh\" bpmnElement=\"")
                    .append(s.elementId()).append("\">\n")
                    .append("        <omgdc:Bounds x=\"").append(s.x()).append("\" y=\"").append(s.y())
                    .append("\" width=\"").append(s.w()).append("\" height=\"").append(s.h()).append("\"/>\n")
                    .append("      </bpmndi:BPMNShape>\n");
        }
        for (Edge e : ctx.edges) {
            di.append("      <bpmndi:BPMNEdge id=\"").append(e.flowId()).append("_eg\" bpmnElement=\"")
                    .append(e.flowId()).append("\">\n");
            for (int[] p : e.points()) {
                di.append("        <omgdi:waypoint x=\"").append(p[0]).append("\" y=\"").append(p[1]).append("\"/>\n");
            }
            di.append("      </bpmndi:BPMNEdge>\n");
        }
        di.append("    </bpmndi:BPMNPlane>\n");
        di.append("  </bpmndi:BPMNDiagram>\n");

        StringBuilder xml = new StringBuilder(8192);
        xml.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
                .append("<definitions xmlns=\"http://www.omg.org/spec/BPMN/20100524/MODEL\"\n")
                .append("             xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\"\n")
                .append("             xmlns:bpmndi=\"http://www.omg.org/spec/BPMN/20100524/DI\"\n")
                .append("             xmlns:omgdc=\"http://www.omg.org/spec/DD/20100524/DC\"\n")
                .append("             xmlns:omgdi=\"http://www.omg.org/spec/DD/20100524/DI\"\n")
                .append("             xmlns:flowable=\"http://flowable.org/bpmn\"\n")
                .append("             targetNamespace=\"http://material.com/approval\">\n\n")
                .append("  <process id=\"").append(esc(processKey)).append("\" name=\"").append(esc(displayName))
                .append("\" isExecutable=\"true\">\n")
                .append(body)
                .append("  </process>\n\n")
                .append(di)
                .append("</definitions>\n");
        return xml.toString();
    }

    private static String esc(String value) {
        return value == null ? "" : value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
