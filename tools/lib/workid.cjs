// 作品确定性 ID（generate 与测试共用同一实现，禁镜像）
// id = bookKey + "-" + sha256(title|author|首行norm)[:10]；同 ID 冲突（同题同首行异后文）追加全文哈希 6 位消歧。
// 与书内顺序无关：同书重排/插入不改变既有作品 ID。
const crypto = require("node:crypto");
const normKey = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");

function workId(bookKey, title, author, firstLine, fullLines) {
  const identity = JSON.stringify([bookKey, title, author || "", fullLines || [firstLine || ""]]);
  const base = crypto.createHash("sha256").update(identity, "utf8").digest("hex").slice(0, 16);
  if (fullLines && fullLines.length) {
    return { base: base, id: base, full: crypto.createHash("sha256").update(fullLines.join("\n"), "utf8").digest("hex").slice(0, 6) };
  }
  return { base: base, id: base, full: null };
}
module.exports = { workId, normKey };
