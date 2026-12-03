# 冻结输入与复现

`original-corpus.json` 是既有原始语料快照；构建从其校验后的内容重做机械基线，再应用 `editorial-layer-rc3.json` 的审读与修源层。文件名保留历史标识，不代表当前软件版本。

`common-characters.json` 只保存既有常用字白名单的等价字符集合，不包含旧参考译文。`rc2-works-identity-fixture.json` 保留作品身份回归依据。`semantic-curation-draft.json` 与 `cultural-notes-draft.json` 是 AI 辅助初审材料，最终公开释读以生成的 `data/culture.json` 为准。

`FROZEN-INPUTS.json` 逐文件锁定必要输入；`tools/lib/editorial.cjs` 另锁定审读层哈希。任何输入变更须重新实质审读、更新哈希并通过构建，不应为凑数量绕过检查。

本机私有审读回执的旧绝对路径已替换为 `private-review/` 标识；该目录不在公开仓库中，不作为公共构建依赖。回执哈希仅是历史来源标记，不充当公开可重现的专家证明。公开可复现的是原文、坐标、解释、取舍及完整构建过程。

数据与依赖许可见根目录 DATA-LICENSE.md、THIRD-PARTY-NOTICES.md 和 LICENSES/。
