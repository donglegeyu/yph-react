-- 历史数据回填：V14 之前发布过的流程没有 publish_time，用 update_time 近似回填（幂等：仅补空且已发布的记录）
UPDATE appr_process_design
SET publish_time = update_time
WHERE published_version > 0 AND publish_time IS NULL;
