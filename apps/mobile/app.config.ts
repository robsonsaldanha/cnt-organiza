import type { ConfigContext, ExpoConfig } from "expo/config";

/** Complementa o app.json: versionCode do Android vem do número do build no CI. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    versionCode: Number(process.env.ANDROID_VERSION_CODE ?? 1),
  },
});
