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
