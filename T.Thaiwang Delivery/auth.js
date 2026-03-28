// ไฟล์ auth.js
document.getElementById('loginForm').addEventListener('submit', function(e) {
    e.preventDefault();

    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;

    // เงื่อนไขสำหรับแอดมินตามที่จ๊ะกำหนด
    if (user === 'admin' && pass === '123456789') {
        alert('ยินดีต้อนรับท่านแอดมิน ธ.ไทวัง จ้า!');
        // เก็บสถานะแอดมินไว้ (เผื่อใช้เช็คสิทธิ์หน้าอื่น)
        localStorage.setItem('userRole', 'admin');
        window.location.href = 'admin.html';
    } 
    else {
        // สำหรับผู้ใช้ทั่วไป (ในที่นี้ให้เข้าได้เลย หรือจ๊ะจะเพิ่มระบบสมัครสมาชิกภายหลังก็ได้จ้ะ)
        alert('เข้าสู่ระบบสำเร็จ (โหมดผู้ใช้ทั่วไป)');
        localStorage.setItem('userRole', 'user');
        window.location.href = 'index.html';
    }
});

// ฟังก์ชันลืมรหัสผ่าน
window.forgotPass = function() {
    alert('สำหรับแอดมิน: รหัสคือ 123456789 จ้า\nสำหรับผู้ใช้ทั่วไป: โปรดติดต่อเจ้าหน้าที่ ธ.ไทวัง ที่เบอร์ 0XX-XXX-XXXX');
};