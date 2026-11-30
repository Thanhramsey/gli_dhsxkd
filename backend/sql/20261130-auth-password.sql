-- Chạy bằng chủ sở hữu bảng trước khi cấp mật khẩu mới.
-- Giữ nguyên dữ liệu cũ; chỉ mở rộng cột nếu chưa đủ 255 byte.
DECLARE
  v_length NUMBER;
  v_type VARCHAR2(30);
BEGIN
  SELECT DATA_LENGTH, DATA_TYPE INTO v_length, v_type
    FROM USER_TAB_COLUMNS
   WHERE TABLE_NAME = 'V_NGUOIDUNG_DIABAN' AND COLUMN_NAME = 'MATKHAU';
  IF v_type <> 'VARCHAR2' THEN
    RAISE_APPLICATION_ERROR(-20001, 'Can kiem tra kieu cot MATKHAU truoc khi chuyen sang VARCHAR2(255 CHAR).');
  END IF;
  IF v_length < 255 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE V_NGUOIDUNG_DIABAN MODIFY (MATKHAU VARCHAR2(255 CHAR))';
  END IF;
END;
/
