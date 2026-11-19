package com.material.server.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.material.server.entity.SysGrant;
import com.material.server.mapper.SysGrantMapper;
import com.material.server.service.SysGrantService;
import org.springframework.stereotype.Service;

@Service
public class SysGrantServiceImpl extends ServiceImpl<SysGrantMapper, SysGrant> implements SysGrantService {
}
