import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto, UpdateTemplateDto } from './templates.dto';
import { PlatformAdminGuard } from '../common/platform-admin.guard';
import { CurrentAuth } from '../common/decorators/current.decorators';
import type { AuthContext } from '../auth/auth.types';

@ApiTags('templates')
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  list() {
    return this.templates.listEnabled();
  }
}

@ApiTags('admin-templates')
@UseGuards(PlatformAdminGuard)
@Controller('admin/templates')
export class AdminTemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  list() {
    return this.templates.listAdmin();
  }

  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateTemplateDto) {
    return this.templates.create(auth.user.id, dto);
  }

  @Patch(':templateId')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('templateId') templateId: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.templates.update(auth.user.id, templateId, dto);
  }
}
