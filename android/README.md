# Android 壳工程

把 https://kecheng.yycos.com.cn 装成一个 APK 用的最小 WebView 壳。
应用本体还是这个仓库的 PWA，APK 只做容器：没有原生业务逻辑，也不保存数据。

- 包名 `com.yanyuchen.xiaochengstudy`
- minSdk 24 / targetSdk 34
- 权限：只有 `INTERNET`
- 行为：返回键网页后退；站外链接跳系统浏览器；文件上传走系统选择器
- 主题色 `#223328`，图标用仓库里的浅雾纸白图标

## 构建

```sh
cd android && ./build.sh
```

需要 aapt2、apksigner、zipalign、d8（r8.jar）、Android SDK 的 android.jar，以及 JDK。
签名密钥不在仓库里，放在本机 `~/.keys/`。
