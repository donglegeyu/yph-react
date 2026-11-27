package com.material.approval.common;

import java.util.List;

/** 统一分页响应契约：list / pageNum / pageSize（对齐 company-ui PageResponse）。 */
public record PageData<T>(List<T> list, long total, long pageNum, long pageSize) {
}
