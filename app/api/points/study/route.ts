import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { sbRpc } from "@/lib/server/admin";
import { requirePointsAccount } from "@/lib/server/points";
import { getRequestSize, handleRouteError, jsonError, readJsonObject } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** نقاط فَهِّمني: بدء دراسة ملف، نبضة الوقت، ثم المطالبة الاختيارية بالنقاط. */

const HEX64 = /^[a-f0-9]{64}$/;
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    // النقاط متاحة للاشتراك/التجربة/باقات الخدمتين النشطة (وليس للمفتاح المنتهي بلا باقة).
    await requireAccess(request, { allowPass: true });
    const account = await requirePointsAccount(request);

    if (getRequestSize(request) > 25_000) {
      return jsonError("طلب كبير جدًا.", 413, "PAYLOAD_TOO_LARGE");
    }
    const body = await readJsonObject(request);
    if (!body) return jsonError("طلب غير صالح.", 400, "INVALID_JSON");

    const action = body.action;
    const fileHash = typeof body.fileHash === "string" ? body.fileHash.toLowerCase() : "";
    if (!HEX64.test(fileHash)) {
      return jsonError("بصمة الملف غير صالحة. أعد رفع الملف من جديد.", 400, "INVALID_FILE_HASH");
    }

    if (action === "start") {
      const textHash = typeof body.textHash === "string" ? body.textHash.toLowerCase() : "";
      const fileName = typeof body.fileName === "string" ? body.fileName.trim().slice(0, 200) : "";
      const pageCount =
        typeof body.pageCount === "number" && Number.isInteger(body.pageCount) ? body.pageCount : 0;
      if (!HEX64.test(textHash) || !fileName || pageCount < 1 || pageCount > 5000) {
        return jsonError("بيانات الملف غير مكتملة. أعد رفع الملف من جديد.", 400, "INVALID_FILE_META");
      }
      const result = await sbRpc<Record<string, unknown>>("start_point_study", {
        p_key_id: account.id,
        p_file_hash: fileHash,
        p_text_hash: textHash,
        p_file_name: fileName,
        p_page_count: pageCount,
      });
      return NextResponse.json(result, { headers: NO_STORE });
    }

    if (action === "heartbeat") {
      const result = await sbRpc<Record<string, unknown>>("heartbeat_point_study", {
        p_key_id: account.id,
        p_file_hash: fileHash,
      });
      return NextResponse.json(result, { headers: NO_STORE });
    }

    if (action === "claim") {
      const quizCorrect =
        typeof body.quizCorrect === "number" && Number.isInteger(body.quizCorrect) ? body.quizCorrect : -1;
      const quizTotal =
        typeof body.quizTotal === "number" && Number.isInteger(body.quizTotal) ? body.quizTotal : -1;
      const result = await sbRpc<Record<string, unknown>>("award_point_for_file", {
        p_key_id: account.id,
        p_file_hash: fileHash,
        p_quiz_correct: quizCorrect,
        p_quiz_total: quizTotal,
      });
      return NextResponse.json(result, { headers: NO_STORE });
    }

    return jsonError("إجراء غير معروف.", 400, "INVALID_ACTION");
  } catch (error) {
    return handleRouteError(error, "points-study");
  }
}
