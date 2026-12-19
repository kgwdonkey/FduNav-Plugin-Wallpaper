# 映景壁纸 · FduNav 桌面端与移动端

在 FduNav 中使用本地图片或静音循环视频。桌面端可拖动顶部空白处移动窗口，右上角保留窗口按钮。手机和平板会按可用空间切换底部导航和侧栏，支持横竖屏切换。

**移动端适配目前在 main 分支。** 请用本页的源码构建方法生成包含两端界面的同一个 `package.zip`。下方 v1.0.4 发行包仅适用于桌面端。

[下载最新版 package.zip](https://github.com/kgwdonkey/FduNav-Plugin-Wallpaper/releases/latest/download/package.zip) · [v1.0.4 更新记录](https://github.com/kgwdonkey/FduNav-Plugin-Wallpaper/releases/tag/v1.0.4) · [反馈问题](https://github.com/kgwdonkey/FduNav-Plugin-Wallpaper/issues)

**从 v1.0.1 升级**　新版增加了「插件管理」权限。更新后请查看权限并重新启用，选择「使用整窗界面」。原有壁纸库和显示偏好会保留。从 v1.0.2 升级无需新增权限。

**从 v1.0.3 更新**　保持原有权限。直达插件市场时会读取已保存的消息偏好，已有完整资料的账号无需再点一次偏好页。未登录、资料缺失时仍需完成首次设置。邮箱设置沿用新版空状态和编辑确认。

## 从哪里打开

1. 打开 **设置 → 插件 → 插件市场**，找到「映景壁纸」后点 **安装**。如果尚未列出，可在 **插件管理 → 安装插件 → 从压缩包安装** 中选择上面的 `package.zip`，无需解压。
2. 在「插件管理」中阅读权限并启用，再点 **使用整窗界面**。同一时间只能使用一个整窗插件。
3. 点击**侧边栏分隔线上方的风景图标**。悬停提示为「壁纸」。窄窗口会把导航移到底部，图标在分隔线左边。再次点击即可返回原页面。也可以直接点其他导航图标。
4. 在壁纸库选择「青岚」「橘洲」「星河」中的一幅，或点 **导入图片或视频**。支持多选，桌面端还可直接拖放。第一份成功导入的素材会自动应用。
5. 在 **设置 → 插件** 可以直接切换「插件管理」与「插件市场」。浏览或刷新列表时，壁纸、侧栏和视频播放状态都会保留。

![壁纸延伸到标题栏，侧栏分隔线上方是壁纸库入口](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-Wallpaper/v1.0.4/docs/gallery.png)

## 显示与播放

| 想做什么 | 操作 |
| --- | --- |
| 调整构图 | 在「显示设置」选择铺满、完整或拉伸。铺满时可调整水平和垂直取景。完整模式会保留画面比例，边缘可能留空。 |
| 让文字更清楚 | 增加背景模糊、遮罩浓度或面板不透明度。浅色主题提亮背景，深色主题压暗背景。点「重置画面」可恢复默认显示参数。 |
| 查看实际效果 | 「预览界面」暂时收起编辑面板，显示当前页面。「放大预览」去掉遮罩和模糊。点击「退出预览」或按 Esc 返回，再按一次 Esc 关闭面板。 |
| 控制视频 | 在壁纸库或「显示设置」中暂停、继续，播放速度可设为 0.5 到 2 倍。窗口隐藏或最小化时暂停，恢复后保留手动暂停状态。 |
| 自动轮换 | 选择间隔后关闭面板，当前分组至少需两项。「我的壁纸」和「内置风景」分开轮换。可开启随机顺序。打开面板或隐藏窗口会暂停计时，返回后重新计时。 |

![深色主题下的聊天页面，使用模拟数据](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-Wallpaper/v1.0.4/docs/chat-dark.png)

## 恢复默认界面

壁纸库右上方的开关仅用于隐藏背景。要退出整窗模式，请在 **设置 → 插件 → 插件管理** 中点击 **恢复默认界面**，随后可以禁用或卸载。若界面无法操作，可从托盘打开插件管理，或完全退出后用 `--safe-mode` 启动 FduNav。

在 **设置 → 关于** 点击版本旁的刷新图标进入原生「关于」页，再点一次刷新图标检查主程序更新。旧宿主会先打开原生设置，请手动选择「关于」。

在 **设置 → 插件** 点击 **检查更新** 会打开原生管理器，可在其中检查插件更新或打开其他插件的桌面组件。界面隐藏时会暂停视频与轮换，点击「返回整窗界面」后恢复。安装、卸载、启用或禁用插件会使宿主重新加载，重新加载后会读取已保存的壁纸设置。

## 格式和本地数据

- 推荐 JPG、PNG、WebP、GIF、MP4（H.264）和 WebM（VP9）。还会尝试 AVIF、BMP、M4V、MOV、OGV。是否支持取决于设备上的 Electron 或 WebView 解码器，文件后缀无法保证兼容。解码失败的素材不会入库。视频无画面时可转为上述推荐格式。
- 仅作用于 FduNav 的主窗口，系统桌面和其他独立窗口不受影响。没有 Steam 订阅、网页壁纸、创意工坊项目或 scene.pkg 渲染功能。
- 媒体导入不上传文件，同一配置下切换校园账号仍可见。请保留原文件。
- 桌面端的媒体副本、缩略图和偏好保存在 IndexedDB，可用空间取决于本地磁盘与运行时配额。
- 移动端使用宿主的插件存储。媒体库最多占用 4 MiB，包含编码与缩略图，给偏好和仪表盘布局预留空间。超出容量的素材会标为「仅本次」，重载后需重新导入。
- 在缩略图上点垃圾桶并确认可移除一项。「清空」删除个人壁纸库副本，保留原文件。**卸载前如需删除这些副本，请先清空**。宿主卸载插件时可能保留浏览器存储。

## 权限和兼容性

目标是 [FduNav-Desktop](https://github.com/CPJiNan/FduNav-Desktop/tree/77989e48b1f8528ceed8ff38eaa5c1243cdd0324) 和 [FduNav-Mobile](https://github.com/CPJiNan/FduNav-Mobile/tree/d1ec727ed35f01b97be862e0afde36325f9e920d) 的插件 API 1。普通插件页运行在独立 iframe 中，无法直接修改原窗口背景。因此本插件通过 `views.app` 运行随包编译的原版 React 界面，在该界面底下绘制壁纸。无需修改已安装的 FduNav。

**整窗模式声明了 [20 项服务权限](https://github.com/kgwdonkey/FduNav-Plugin-Wallpaper/blob/v1.0.4/plugin.json)。** 原有的 19 项业务权限用于登录、账号与主题、聊天、邮件、通知、课表、日历、校园卡和 LLM 设置等页面。输入和业务数据会经过插件内的界面代码。请只安装可信来源的包。

新增的 `plugins` 权限用于在整窗界面内运行 FduNav 的插件管理和市场页面，包括查看已安装列表、访问市场、查看文档、安装、启停、卸载和切换整窗插件。这项权限也可以管理其他插件。壁纸模块本身不调用校园数据接口。清单未申请外部域名、独立网络访问、后台任务或独立窗口权限。

同一时间只能有一个整窗界面。支持设置插槽的主程序会在「设置」的相应分类内显示已启用的扩展，例如「LLM」中的 Codex 连接。没有扩展、使用旧版宿主或加载失败时仍可使用内置面板。独立页面及替换设置均由 FduNav 隔离显示。打开壁纸编辑器会收起被遮挡的插件，返回时该插件可能重新加载。请先保存正在编辑的内容。

移动端使用对应的宿主界面，支持触摸排序、系统软键盘和设置页返回。Codex 扩展的本机助手需要桌面端，移动端可使用 API 配置及 LLM 开关。

采用[外观接入示例](https://github.com/kgwdonkey/FduNav-Plugin-Codex/tree/main/integrations/appearance)的扩展可以跟随明暗模式、配色和按钮样式。只传递公开的外观参数，不传壁纸文件或个人设置。桌面端可通过托盘的「原生设置」访问主程序专属操作。

## 参考与授权

- 使用 [FduNav-Desktop 的 SDK 和原版界面](https://github.com/CPJiNan/FduNav-Desktop/tree/77989e48b1f8528ceed8ff38eaa5c1243cdd0324/src)，参考 [CPJiNan 的莱茵生命 UI](https://github.com/CPJiNan/FduNav-Plugin-RhineLabUI/tree/0d21841af891eefc65006c94960cb83e55541c20) 整窗接入方式。服务桥接及沙箱表单处理改编自该项目，按本插件的权限与窗口布局调整。FduNav 及莱茵生命 UI 的原作者为 CPJiNan 和相关贡献者。
- 移动端的独立入口、仪表盘和导出适配复用了[新秩序主题](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI)的实现。
- 借鉴 DeepSeek Harness 社区 [dsh-wallpaper-bg](https://github.com/nishuoyang/dsh-wallpaper-bg) 的本地媒体库、首帧缩略图和交叉淡入，[dsh-wallpaper-engine](https://github.com/sakuraaa667/dsh-wallpaper-engine) 的静音循环与画面适配，[dsh-any-background](https://github.com/Tkingxiao/dsh-any-background) 的取景和透明度调节，以及 [wallpaper-plugin](https://github.com/Ayase34/wallpaper-plugin) 的轮换时机。以上插件均无需另装。
- 按 AGPL-3.0 发布，见 [LICENSE](https://github.com/kgwdonkey/FduNav-Plugin-Wallpaper/blob/main/LICENSE)。安装包包含依赖许可 `THIRD_PARTY.md` 和 `THIRD_PARTY_MOBILE.md`。内置风景由 `scripts/scenes.mjs` 生成。界面截图使用测试配置与模拟数据。

## 从源码构建

需要 Node.js 24、npm、Python 3 和 Git。默认从同一父目录读取两个宿主的源码与依赖，构建不会改动已安装的客户端。

```sh
git clone https://github.com/CPJiNan/FduNav-Desktop.git
git -C FduNav-Desktop checkout --detach 77989e48b1f8528ceed8ff38eaa5c1243cdd0324
git clone https://github.com/CPJiNan/FduNav-Mobile.git
git -C FduNav-Mobile checkout --detach d1ec727ed35f01b97be862e0afde36325f9e920d
git clone https://github.com/kgwdonkey/FduNav-Plugin-Wallpaper.git
cd FduNav-Desktop
npm ci --ignore-scripts
cd ../FduNav-Mobile
npm install --ignore-scripts --package-lock=false
cd ../FduNav-Plugin-Wallpaper
npm test
npm run package
```

产物为 `dist/` 和 `package.zip`。可用环境变量 `FDUNAV_ROOT` 和 `FDUNAV_MOBILE_ROOT` 分别指定桌面端和移动端源码目录。构建会拦截缺少独立设置初始化的旧基线。随包编译的界面需要重新构建才能取得上游界面修复，宿主提供的设置扩展按运行时路由载入。Windows 默认调用 `python`，其他系统调用 `python3`。可通过环境变量 `PYTHON` 指定解释器。

## 运行桌面测试

另需 FFmpeg（含 libx264 和 libvpx-vp9）。测试使用独立临时配置、生成的媒体和模拟校园服务，无需登录。系统文件选择由自动化代选。Windows 的原生可见性测试会短暂置前一个测试窗口。

```sh
cd ../FduNav-Desktop
npx install-electron
npm run build
cd ../FduNav-Plugin-Wallpaper
npm install --no-save --package-lock=false playwright@1.62.1
npm run test:electron
npm run test:layout
```

布局测试覆盖明暗主题、7 个主页面、日历的 5 种视图、11 个设置页、插件市场、壁纸库、显示设置及两种预览。检查标题栏透明度、画面边界、导航按钮位置和水平溢出。桌面回归还将顶部空白处的实际像素与透明背景和旧版底色进行对比，并检查拖动区域避开窗口按钮和退出预览按钮。报告和截图保存在 `artifacts/`。可设置 `WALLPAPER_TEST_SCALE` 为 `1.25` 或 `1.5` 测试其他缩放比例。
