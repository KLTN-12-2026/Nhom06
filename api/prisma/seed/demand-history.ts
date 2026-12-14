import * as fs from 'node:fs';
import * as path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

const SYNTHETIC_SALES_CSV_PATH = path.join(__dirname, 'data', 'synthetic_sales.csv');
const BATCH_SIZE = 2000;
const SIMULATED_SOURCE = 'SIMULATED';

interface CsvDemandRow {
  date: string;
  productCode: string;
  qty: string;
}

function parseSyntheticSalesCsv(content: string): CsvDemandRow[] {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    throw new Error('File synthetic_sales.csv rỗng');
  }

  const header = lines[0];
  if (header !== 'date,product_code,qty') {
    throw new Error(`Header file synthetic_sales.csv không đúng chuẩn: ${header}`);
  }

  const rows: CsvDemandRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const parts = lines[i].split(',');
    if (parts.length !== 3) {
      throw new Error(`Dòng ${i + 1} trong synthetic_sales.csv không hợp lệ: ${lines[i]}`);
    }
    const [date, productCode, qty] = parts.map((part) => part.trim());
    rows.push({ date, productCode, qty });
  }

  return rows;
}

/**
 * Số ngày cần dời lịch sử SIMULATED: bội số của 7 (giữ đúng thứ trong tuần) sao cho ngày cuối
 * gần D - 1 nhất mà không vượt quá. Trả 0 nếu ngày cuối đã nằm trong 7 ngày trước D.
 */
export function computeSimulatedHistoryShiftDays(lastHistoryDate: string, anchorDate: string): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const last = Date.parse(`${lastHistoryDate}T00:00:00.000Z`);
  const target = Date.parse(`${anchorDate}T00:00:00.000Z`) - dayMs;
  const gapDays = Math.round((target - last) / dayMs);
  return Math.floor(gapDays / 7) * 7;
}

/** Ngày cuối cùng (YYYY-MM-DD) trong file dữ liệu mô phỏng. */
export function getSyntheticSalesLastDate(): string {
  const rows = parseSyntheticSalesCsv(fs.readFileSync(SYNTHETIC_SALES_CSV_PATH, 'utf-8'));
  return rows.reduce((max, row) => (row.date > max ? row.date : max), rows[0].date);
}

/**
 * Nạp lịch sử nhu cầu SIMULATED từ CSV. `shiftDays` dời toàn bộ ngày (seed demo dùng để
 * ngày cuối sát hôm qua); mặc định 0 giữ nguyên ngày trong file.
 */
export async function seedDemandHistory(prisma: PrismaClient, shiftDays = 0): Promise<number> {
  const csvContent = fs.readFileSync(SYNTHETIC_SALES_CSV_PATH, 'utf-8');
  const parsedRows = parseSyntheticSalesCsv(csvContent);
  const dayMs = 24 * 60 * 60 * 1000;

  const products = await prisma.product.findMany({
    select: { id: true, code: true },
  });
  const productIdByCode = new Map(products.map((product) => [product.code, product.id]));

  const records: Prisma.DemandHistoryCreateManyInput[] = parsedRows.map((row) => {
    const productId = productIdByCode.get(row.productCode);
    if (!productId) {
      throw new Error(`Không tìm thấy sản phẩm ${row.productCode} khi seed demand_history`);
    }
    return {
      productId,
      historyDate: new Date(Date.parse(`${row.date}T00:00:00.000Z`) + shiftDays * dayMs),
      qty: new Prisma.Decimal(row.qty),
      source: SIMULATED_SOURCE,
    };
  });

  let insertedCount = 0;
  for (let offset = 0; offset < records.length; offset += BATCH_SIZE) {
    const batch = records.slice(offset, offset + BATCH_SIZE);
    const result = await prisma.demandHistory.createMany({
      data: batch,
      skipDuplicates: true,
    });
    insertedCount += result.count;
  }

  return insertedCount;
}
