import type { RuntimeEnvironment } from "@/domain/environment";
import { DEFAULT_LOCALE, type Locale } from "./locale";
import { translate } from "./messages";
export const ENVIRONMENT_NOTICES = {
  development: ["STG", "演示数据"],
  test: ["STG", "测试样例数据"],
  "local-review": ["STG", "游戏版本资料"],
  production: ["PRD", "在线数据"],
} satisfies Record<RuntimeEnvironment, string[]>;
export function getEnvironmentTitlePrefix(
  environment: RuntimeEnvironment,
  locale: Locale = DEFAULT_LOCALE,
): string {
  return `[${translate(locale, ENVIRONMENT_NOTICES[environment][0])}] `;
}
