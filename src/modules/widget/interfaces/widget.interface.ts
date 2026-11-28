import { IQueryResponse } from '@/modules/rag/interfaces/rag.interface';

export interface IWidgetSettingsResponse {
  widget_key: string;
  widget_enabled: boolean;
  widget_title: string;
  welcome_message: string;
  primary_color: string;
  allowed_origins: string[];
  embed_script: string;
}

export interface IUpdateWidgetSettingsInput {
  widget_enabled?: boolean;
  widget_title?: string;
  welcome_message?: string;
  primary_color?: string;
  allowed_origins?: string[];
}

export interface IPublicWidgetConfigResponse {
  widget_enabled: boolean;
  widget_title: string;
  welcome_message: string;
  primary_color: string;
}

export interface IPublicWidgetSource {
  document_name: string;
  page_number: number | null;
}

export interface IWidgetStreamResponse {
  stream: AsyncGenerator<string, void, unknown>;
  sources: IQueryResponse['sources'];
}
