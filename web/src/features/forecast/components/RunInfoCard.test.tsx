import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type LatestForecastRun } from '../types';
import { RunInfoCard } from './RunInfoCard';

function buildRun(
  dataSource: LatestForecastRun['dataSource'],
  modelDataSource: string,
): LatestForecastRun {
  return {
    id: 'run-1',
    modelVersion: 'rf-v1',
    finishedAt: '2026-12-14T09:00:00.000Z',
    horizonDays: 60,
    forecastStart: '2026-12-14',
    dataSource,
    metrics: {
      model: { mean_mae: 5.38, mean_rmse: 8.06 },
      baseline: { mean_mae: 6.65, mean_rmse: 9.17 },
      modelInfo: {
        trainStart: '2024-12-01',
        trainEnd: '2026-09-23',
        nRows: 12680,
        dataSource: modelDataSource,
      },
      horizonDays: 60,
      productCount: 20,
      dataSource,
      skipped: [],
    },
  } as LatestForecastRun;
}

describe('RunInfoCard: nhãn dữ liệu mô phỏng', () => {
  it('lượt FULL trộn dữ liệu (MIXED) với mô hình ghi SIMULATED vẫn hiện "(mô phỏng)"', () => {
    render(<RunInfoCard run={buildRun('MIXED', 'SIMULATED')} />);
    expect(screen.getByText('(mô phỏng)')).toBeInTheDocument();
  });

  it('chỉ ẩn nhãn khi cả lịch sử lẫn dữ liệu huấn luyện đều là dữ liệu thực tế', () => {
    render(<RunInfoCard run={buildRun('ACTUAL', 'ACTUAL')} />);
    expect(screen.queryByText('(mô phỏng)')).not.toBeInTheDocument();
  });
});
