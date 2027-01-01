# คิวงานหมอลำ — React + Supabase

## สิ่งที่มีในชุดเริ่มต้น
- เข้าสู่ระบบด้วยชื่อผู้ใช้/รหัสผ่านผ่าน Supabase Edge Function `login-username`
- โหลดทีมจาก `team_members` และ `teams`
- แสดงคิวงานแยกตามทีม โดยใช้ RLS เป็นตัวควบคุมสิทธิ์จริง
- เพิ่ม/แก้ไข/ลบคิวงานสำหรับ role `admin` และ `editor`
- วันที่แสดงด้วยปฏิทินไทย พ.ศ. (ฐานข้อมูลยังเก็บเป็น DATE ปกติ)
- บันทึกพิกัด GPS ได้ทั้งกรอกเองและใช้ตำแหน่งอุปกรณ์
- เปิดพิกัดใน Google Maps

## 1) ติดตั้ง
```bash
npm install
cp .env.example .env
```
ใส่ Project URL และ publishable/anon key ใน `.env` แล้วรัน:
```bash
npm run dev
```

## 2) ตั้งค่า Username Login แบบปลอดภัย
Supabase Auth ใช้อีเมล/รหัสผ่านเป็นค่าเริ่มต้น แต่โปรเจกต์นี้มี `profiles.username`
จึงใช้ Edge Function เพื่อค้นหา user ID จาก username ฝั่งเซิร์ฟเวอร์ แล้วให้ Supabase Auth
ตรวจรหัสผ่านตามปกติ **ห้ามนำ service role key ไปใส่ในไฟล์ .env ฝั่ง Vite**

ตั้งค่า secrets ให้ Edge Function:
```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
supabase secrets set SUPABASE_ANON_KEY=YOUR_ANON_KEY
```
จากนั้น deploy:
```bash
supabase functions deploy login-username
```
ฟังก์ชันนี้สมมติว่า `profiles.id` ตรงกับ `auth.users.id` และบัญชีมีอีเมลใน Supabase Auth
หากยังไม่มี username/profile mapping ต้องจัดการบัญชีให้เรียบร้อยก่อนเปิดใช้งาน

## 3) ข้อกำหนดฐานข้อมูลที่ใช้
ตารางและคอลัมน์ตาม schema ที่ตรวจพบ:
- `profiles(id, username, display_name)`
- `teams(id, team_name)`
- `team_members(id, team_id, user_id, role)`
- `events(id, team_id, event_name, event_date, event_time, location, latitude, longitude, status, responsible_person, notes, created_by, created_at, updated_at)`

ค่าบทบาทที่โค้ดใช้: `admin`, `editor`, `viewer`
หาก role ในฐานข้อมูลใช้คำอื่น ให้ปรับให้ตรงกัน

## 4) ข้อควรตรวจสอบก่อนใช้งานจริง
- ตรวจว่า RLS policies และ helper functions ปลอดภัย รวมถึง `team_members` ไม่มี recursion
- ตรวจว่า `profiles.id = auth.uid()` และ username ไม่ซ้ำกัน
- ตรวจให้แน่ใจว่าไม่มีผู้ใช้ทั่วไปเข้าถึง service role key
- ตาราง `teams` ยังไม่มี policy สำหรับสร้าง/แก้ไข/ลบทีม จึงยังไม่ได้ทำหน้าจอจัดการทีมใน starter นี้
- หน้า Members ยังเป็น placeholder; จะเพิ่มหลังยืนยันนโยบายการจัดการสมาชิก
- ควรเพิ่ม rate limiting / CAPTCHA สำหรับการเข้าสู่ระบบ และจำกัด CORS ของ Edge Function เป็นโดเมนจริงก่อน production
