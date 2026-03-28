import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, doc, deleteDoc, updateDoc, getDocs, where } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// ใช้ Firebase Config ของคุณ
const firebaseConfig = {
    apiKey: "AIzaSyBzfPCiOXnQRnlhZsjVJGBw8VtHEBSQRI0",
    authDomain: "t-thaiwang-web.firebaseapp.com",
    projectId: "t-thaiwang-web",
    storageBucket: "t-thaiwang-web.firebasestorage.app",
    messagingSenderId: "16022441225",
    appId: "1:16022441225:web:8e72e2f47ea6eb58b297d8"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let editId = null;

// --- 1. ส่วนจัดการข้อมูลพนักงาน (CRUD) สำหรับแอดมิน ---

const driverListTable = document.getElementById('driver-list-table');
const driverForm = document.getElementById('driverForm');

if (driverListTable) {
    onSnapshot(collection(db, "drivers"), (snapshot) => {
        let html = '';
        snapshot.forEach((snapshotDoc) => {
            const d = snapshotDoc.data();
            html += `
                <tr>
                    <td><strong>${d.name}</strong></td>
                    <td>${d.phone}</td>
                    <td><span class="zone-badge">ต.${d.zone}</span></td>
                    <td>
                        <div class="action-btns" style="display: flex; gap: 8px; justify-content: center;">
                            <button onclick="prepareEditDriver('${snapshotDoc.id}', '${d.name}', '${d.phone}', '${d.zone}')" 
                                style="color: #f1c40f; background: none; border: 1px solid #f1c40f; padding: 6px 12px; border-radius: 8px; cursor: pointer; font-weight: 600;">แก้ไข</button>
                            <button onclick="deleteDriver('${snapshotDoc.id}')" 
                                style="color: #e74c3c; background: none; border: 1px solid #e74c3c; padding: 6px 12px; border-radius: 8px; cursor: pointer; font-weight: 600;">ลบ</button>
                        </div>
                    </td>
                </tr>
            `;
        });
        driverListTable.innerHTML = html || '<tr><td colspan="4" style="text-align:center; padding: 30px; color: #999;">ยังไม่มีข้อมูลพนักงานในระบบ</td></tr>';
    });
}

if (driverForm) {
    driverForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('submitBtn');
        const name = document.getElementById('dName').value;
        const phone = document.getElementById('dPhone').value;
        const zone = document.getElementById('dZone').value;

        btn.disabled = true;
        btn.innerText = 'กำลังบันทึก...';

        try {
            if (editId) {
                await updateDoc(doc(db, "drivers", editId), { name, phone, zone });
                alert('อัปเดตข้อมูลพนักงานเรียบร้อยแล้ว');
                resetForm();
            } else {
                await addDoc(collection(db, "drivers"), { name, phone, zone, createdAt: new Date() });
                alert('บันทึกข้อมูลพนักงานใหม่สำเร็จ');
                driverForm.reset();
            }
        } catch (err) {
            alert('เกิดข้อผิดพลาด: ' + err.message);
        } finally {
            btn.disabled = false;
            btn.innerText = editId ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูลพนักงาน';
        }
    });
}

window.prepareEditDriver = (id, name, phone, zone) => {
    editId = id;
    document.getElementById('dName').value = name;
    document.getElementById('dPhone').value = phone;
    document.getElementById('dZone').value = zone;
    
    document.getElementById('form-title').innerText = '📝 แก้ไขข้อมูลพนักงาน: ' + name;
    document.getElementById('submitBtn').innerText = 'บันทึกการแก้ไข';
    document.getElementById('cancelEditBtn').style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

const cancelBtn = document.getElementById('cancelEditBtn');
if (cancelBtn) {
    cancelBtn.addEventListener('click', resetForm);
}

function resetForm() {
    editId = null;
    if (driverForm) driverForm.reset();
    if (document.getElementById('form-title')) document.getElementById('form-title').innerText = '➕ เพิ่มพนักงานใหม่';
    if (document.getElementById('submitBtn')) document.getElementById('submitBtn').innerText = 'บันทึกข้อมูลพนักงาน';
    if (document.getElementById('cancelEditBtn')) document.getElementById('cancelEditBtn').style.display = 'none';
}

window.deleteDriver = async (id) => {
    if(confirm('ยืนยันการลบข้อมูลพนักงานคนนี้หรือไม่?')) {
        await deleteDoc(doc(db, "drivers", id));
    }
};

window.logout = () => {
    if(confirm('คุณต้องการออกจากระบบใช่หรือไม่?')) {
        localStorage.clear();
        window.location.href = 'login.html';
    }
};