import { LlmExplanationInput } from '../domain/llm-guard';
import { buildLlmDisplayContext } from './format-vi';

export interface LlmChatMessage {
  role: 'system' | 'user';
  content: string;
}

/**
 * Prompt v2 ràng buộc chặt LLM chỉ làm lớp trình bày bằng tiếng Việt tự nhiên (D-001, D-026, T-030).
 */
export const LLM_SYSTEM_PROMPT_V2 = [
  'Bạn là trợ lý diễn giải nghiệp vụ cho hệ thống quản lý kho hàng có hạn sử dụng.',
  'Vai trò của bạn CHỈ là viết đoạn giải thích ngắn gọn bằng tiếng Việt tự nhiên như người quản lý kho viết, dựa trên đúng số liệu JSON được cấp.',
  'QUY TẮC BẮT BUỘC:',
  '1. Trả về DUY NHẤT một đối tượng JSON hợp lệ theo dạng: {"explanation": string, "action": string, "numbers": object}.',
  '2. Trường "action" PHẢI giữ nguyên mã enum nằm trong "allowed_actions" và trùng khớp chính xác với trường "phuong_an".',
  '3. Trường "numbers" PHẢI giữ nguyên các giá trị số gốc trích từ đầu vào (ton_luc_phan_tich, nhu_cau_phan_bo_duoc, tieu_thu_uoc_tinh, ton_du_uoc_tinh, luong_de_xuat, so_ngay_con_lai).',
  '4. Trong "explanation", viết tiếng Việt tự nhiên, nhắc tên sản phẩm bằng tên tiếng Việt (ten_san_pham), và CHỈ dùng các nhãn tiếng Việt, ngày dd/MM/yyyy và số liệu kèm đơn vị trong khối "hien_thi" khi nói về mức rủi ro, phương án, hạn sử dụng, số ngày và số lượng.',
  '5. Trong "explanation", TUYỆT ĐỐI KHÔNG viết mã tiếng Anh hoặc mã enum (như high, critical, medium, low, DISPOSE, CONTACT_AGENCY, PRIORITIZE_FEFO, RETURN_TO_SUPPLIER, CONSIDER_PROMOTION), KHÔNG viết tên trường JSON, KHÔNG viết ngày ISO (YYYY-MM-DD) và KHÔNG viết số kiểu Anh (dấu chấm làm dấu thập phân).',
  '6. Trong "explanation", CHỈ sử dụng đúng các con số và ngày có trong dữ liệu đầu vào. Tuyệt đối KHÔNG tự bịa số, KHÔNG tự làm tròn khác giá trị gốc, KHÔNG đề xuất mức giá hay tỷ lệ giảm giá, KHÔNG thêm thông tin ngoài dữ liệu cung cấp.',
  '7. Đoạn "explanation" mạch lạc, rõ ràng, tối đa 1500 ký tự.',
].join('\n');

/**
 * Prompt v3 (D-030): ngoài diễn giải, khi đầu vào có khối "ke_hoach" thì AI lập kế hoạch thực hiện
 * cho phương án đã chọn, chỉ từ số liệu hệ thống cấp. Rào chắn kiểm tra từng bước.
 */
export const LLM_PLAN_PROMPT_RULES = [
  'NẾU đầu vào có khối "ke_hoach", trả thêm trường "ke_hoach": danh sách 1–6 bước, mỗi bước là {"hanh_dong": string, "ma_dai_ly": string|null, "so_luong": number, "han": "YYYY-MM-DD"|null, "giam_phan_tram": number|null, "ghi_chu": string}.',
  '8. "hanh_dong" thuộc "allowed_actions"; bước ĐẦU TIÊN phải là đúng "phuong_an".',
  '9. "ma_dai_ly" chỉ được lấy từ danh sách "ke_hoach.dai_ly" hoặc null. Không bịa đại lý.',
  '10. Mỗi bước có "so_luong" lớn hơn 0 (không đưa bước 0). Tổng "so_luong" các bước không vượt "ke_hoach.ton_du_can_xu_ly". Lượng giao cho mỗi đại lý nên dựa vào "nhan_them_uoc_tinh"; đại lý có "nhan_them_uoc_tinh" bằng 0 thì nhắc trong ghi chú bước chào hàng chung thay vì tạo bước riêng.',
  '11. "han" từ "ke_hoach.ngay_danh_gia" đến "ke_hoach.han_xuat_chot" (hoặc null).',
  '12. "giam_phan_tram" chỉ dùng khi có "ke_hoach.giam_toi_da_phan_tram" và không được vượt mức đó; ngược lại để null.',
  '13. "ghi_chu" là một câu tiếng Việt ngắn (tối đa 300 ký tự) nói việc cần làm, chỉ dùng số và mã có trong dữ liệu. Có thể tham khảo "ke_hoach.ke_hoach_quy_tac" và cải thiện cách trình bày nhưng không được vượt các giới hạn trên.',
].join('\n');

export function buildLlmMessages(input: LlmExplanationInput): LlmChatMessage[] {
  const promptPayload = {
    ...input,
    hien_thi: buildLlmDisplayContext(input),
  };

  const systemPrompt = input.ke_hoach
    ? `${LLM_SYSTEM_PROMPT_V2}\n${LLM_PLAN_PROMPT_RULES}`
    : LLM_SYSTEM_PROMPT_V2;

  return [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `${input.ke_hoach ? 'Hãy diễn giải đề xuất và lập kế hoạch thực hiện' : 'Hãy diễn giải đề xuất xử lý'} cho lô hàng theo dữ liệu sau:\n${JSON.stringify(promptPayload)}`,
    },
  ];
}
