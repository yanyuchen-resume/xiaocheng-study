# Android 预览包

`com.yanyuchen.xiaochengstudy`，minSdk 24，targetSdk 34。仅声明 INTERNET。预览 5 使用 APK 内的静态页面，网页重新部署不会替换已安装的程序。请安装同包名、同签名且版本号更高的 APK 更新。先备份，若签名不匹配请保留原应用和数据。

## 本地构建

在仓库根目录使用 Node 24、npm、Python 3、JDK 17 及 Android SDK。准备带 aapt、aapt2、apksigner、zipalign 的构建工具目录，API 34 的 android.jar 和可运行 D8 的 R8 JAR。签名库的别名为 xiaocheng，脚本使用同一口令打开库和密钥。个人密钥只用于自己的构建，禁止加入 Git。示例路径需按本机安装调整。

```sh
npm ci
export BT="$ANDROID_HOME/build-tools/34.0.0"
export AJ="$ANDROID_HOME/platforms/android-34/android.jar"
export R8="$BT/lib/d8.jar"
export KS="$HOME/.keys/xiaocheng-study.jks"
export PASSFILE="$HOME/.keys/xiaocheng-study.pass"
sh android/build.sh
sh android/verify.sh
```

脚本重建 android/build，打包 dist、编译、对齐、签名并验证。产物为 android/build/xiaocheng-study-preview-5.apk。验证脚本检查权限、签名与 assets 一致性。实测环境用独立 r8.jar，其他 SDK 组合需自行验证。

## 数据路径

WebView 从固定 HTTPS 来源下的 /__study_bundle/ 加载包内页面，保留旧来源以便访问既有 IndexedDB。浏览器与 APK 数据分别管理。系统选择器只授权用户选择的文件。分享会交出整个文件，备份含明文教材和记录。自定义模型要求 HTTPS，需允许来源跨域调用。真机检查步骤见 [交付报告](../REPORT.md)。
