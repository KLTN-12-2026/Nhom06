import { describe, expect, it } from 'vitest';
import { readDisplaySetting } from './company';

describe('readDisplaySetting', () => {
  it('dùng giá trị trong .env khi có, bỏ khoảng trắng hai đầu', () => {
    expect(readDisplaySetting('  Kho tổng Hòa Khánh ', 'Kho mặc định')).toBe('Kho tổng Hòa Khánh');
  });

  it('dùng tên mặc định khi biến môi trường không khai báo hoặc để trống', () => {
    expect(readDisplaySetting(undefined, 'Kho mặc định')).toBe('Kho mặc định');
    expect(readDisplaySetting('', 'Kho mặc định')).toBe('Kho mặc định');
    expect(readDisplaySetting('   ', 'Kho mặc định')).toBe('Kho mặc định');
  });
});
