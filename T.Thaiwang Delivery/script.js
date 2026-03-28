// --- 0. ระบบ Guard (ตรวจสอบสิทธิ์การเข้าถึงหน้าเว็บ) ---
const currentPage = window.location.pathname;

if (currentPage.includes('home.html') || currentPage.includes('admin.html')) {
    const role = localStorage.getItem('userRole');
    if (!role) {
        alert('ขออภัย ท่านจำเป็นต้องเข้าสู่ระบบสมาชิกเพื่อดำเนินการต่อ');
        window.location.href = 'login.html';
    }
}

// แสดงชื่อผู้ใช้ในหน้าหลัก
const displayUser = document.getElementById('displayUserName');
if (displayUser && localStorage.getItem('userName')) {
    displayUser.innerText = "ยินดีต้อนรับคุณ " + localStorage.getItem('userName');
}

// ตรวจสอบการจดจำบัญชีผู้ใช้ (Remember Me) เมื่อเข้าสู่หน้าเข้าสู่ระบบ
document.addEventListener('DOMContentLoaded', () => {
    const savedUser = localStorage.getItem('rememberedUser');
    const loginInput = document.getElementById('loginUser');
    const rememberCheckbox = document.getElementById('rememberMe');
    if (savedUser && loginInput && rememberCheckbox) {
        loginInput.value = savedUser;
        rememberCheckbox.checked = true;
    }
});

// --- [ส่วนจัดการสถานะการเข้าสู่ระบบ] ---
window.handleLogin = (userFound) => {
    localStorage.setItem('userRole', userFound.role);
    localStorage.setItem('userName', userFound.username);
    localStorage.setItem('userPhone', userFound.phone);
    if (userFound.role === 'admin') {
        window.location.href = 'admin.html';
    } else {
        window.location.href = 'home.html';
    }
};

// --- [ส่วนจัดการระบบสั่งซื้อและตะกร้าสินค้า] ---
window.orderNow = async (pName, pPrice) => {
    if (!window.location.pathname.includes('home.html')) {
        alert('กรุณาเข้าสู่ระบบสมาชิกเพื่อดำเนินการสั่งซื้อผลิตภัณฑ์');
        window.location.href = 'login.html';
        return;
    }
    window.addToCart(pName, pPrice);
};

// --- 0. ตรวจสอบสิทธิ์ผู้ดูแลระบบ (Admin Guard) ---
if (window.location.pathname.includes('admin.html') ||
    window.location.pathname.includes('products.html') ||
    window.location.pathname.includes('admin_users.html') ||
    window.location.pathname.includes('driver.html') ||
    window.location.pathname.includes('orders.html')) {
    const role = localStorage.getItem('userRole');
    if (role !== 'admin' && role !== 'driver') {
        alert('ขออภัย พื้นที่ส่วนนี้สำหรับผู้ดูแลระบบและพนักงานเท่านั้น กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
        window.location.href = 'login.html';
        throw new Error("Unauthorized access");
    }
}

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, doc, deleteDoc, updateDoc, getDocs, where, limit } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBzfPCiOXnQRnlhZsjVJGBw8VtHEBSQRI0",
    authDomain: "t-thaiwang-web.firebaseapp.com",
    projectId: "t-thaiwang-web",
    storageBucket: "t-thaiwang-web.firebasestorage.app",
    messagingSenderId: "16022441225",
    appId: "1:16022441225:web:8e72e2f47ea6eb58b297d8",
    measurementId: "G-4F0FTDXHYL"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
window.db = db;

// ⭐ ฟังก์ชันพิเศษ: ล้างคำนำหน้า อำเภอ/ตำบล เพื่อความแม่นยำ
const cleanName = (str) => {
    if (!str) return "";
    return str.toString().replace(/อำเภอ|อ\.|ตำบล|ต\./g, "").trim();
};

// 📦 ฟังก์ชันคำนวณจำนวนถังยืมสะสม
window.calculateUserTanks = async (userPhone) => {
    if (!userPhone) return 0;
    const cleanPhone = userPhone.toString().replace(/\D/g, '');
    let maxTanks = 0; 

    try {
        const qOrd = query(collection(db, "orders"), where("customerPhone", "==", cleanPhone));
        const ordSnap = await getDocs(qOrd);

        ordSnap.forEach(docSnap => {
            const ord = docSnap.data();
            if (ord.status !== 'cancelled') {
                if (ord.newTanksAdded !== undefined) {
                    maxTanks += parseInt(ord.newTanksAdded);
                }
                if (ord.tanksLost !== undefined) {
                    maxTanks -= parseInt(ord.tanksLost);
                }
            }
        });
        return maxTanks < 0 ? 0 : maxTanks;
    } catch (err) {
        console.error("Tank Calc Error:", err);
        return 0;
    }
};

let editId = null;
let allProducts = [];
let incomeChart = null;

function getCategoryName(cat) {
    const types = {
        'bottle': 'ประเภทขวด (ซื้อขาด)',
        'tank_buy': 'ประเภทถัง (ซื้อขาด)',
        'tank_rent': 'ประเภทถัง (ยืม/มัดจำ)'
    };
    return types[cat] || 'ไม่ระบุประเภท';
}

function initYearPicker() {
    const yearSelect = document.getElementById('selectYear');
    if (!yearSelect) return;
    const currentYear = new Date().getFullYear();
    for (let i = 0; i < 5; i++) {
        let yearAD = currentYear - i;
        let yearBE = yearAD + 543;
        let opt = document.createElement('option');
        opt.value = yearAD;
        opt.innerHTML = yearBE;
        yearSelect.appendChild(opt);
    }
    document.getElementById('selectMonth').value = new Date().getMonth();
}
initYearPicker();

let allOrdersData = [];
function initDashboard() {
    const qOrders = query(collection(db, "orders"));
    onSnapshot(qOrders, (snapshot) => {
        allOrdersData = [];
        snapshot.forEach(doc => {
            allOrdersData.push(doc.data());
        });
        window.filterFinance();
    });
}

window.filterFinance = () => {
    const monthEl = document.getElementById('selectMonth');
    const yearEl = document.getElementById('selectYear');
    if (!monthEl || !yearEl) return;
    const selectedMonth = parseInt(monthEl.value);
    const selectedYear = parseInt(yearEl.value);
    let total = 0, bottle = 0, tBuy = 0, tRent = 0;
    
    allOrdersData.forEach(ord => {
        if (ord.createdAt && ord.createdAt.toDate) {
            const date = ord.createdAt.toDate();
            if (date.getMonth() === selectedMonth && date.getFullYear() === selectedYear) {
                const orderPrice = parseFloat(ord.totalPrice) || 0;
                total += orderPrice;
                if (ord.items && Array.isArray(ord.items)) {
                    ord.items.forEach(item => {
                        const itemPrice = (parseFloat(item.price) * parseInt(item.qty)) || 0;
                        if (item.name.includes('ขวด')) bottle += itemPrice;
                        else if (item.name.includes('ยืม') || item.name.includes('มัดจำ')) tRent += itemPrice;
                        else if (item.name.includes('ถัง')) tBuy += itemPrice;
                    });
                }
                if (ord.lostTankFine) tRent += parseFloat(ord.lostTankFine);
            }
        }
    });
    
    if (document.getElementById('dash-income-total')) document.getElementById('dash-income-total').innerText = `฿ ${total.toLocaleString()}`;
    if (document.getElementById('dash-income-bottle')) document.getElementById('dash-income-bottle').innerText = `฿ ${bottle.toLocaleString()}`;
    if (document.getElementById('dash-income-tank-buy')) document.getElementById('dash-income-tank-buy').innerText = `฿ ${tBuy.toLocaleString()}`;
    if (document.getElementById('dash-income-tank-rent')) document.getElementById('dash-income-tank-rent').innerText = `฿ ${tRent.toLocaleString()}`;
    updateChart(bottle, tBuy, tRent);
};

if (window.location.pathname.includes('admin.html')) {
    initDashboard();
}

function updateChart(bottle, tBuy, tRent) {
    const ctx = document.getElementById('incomeChart');
    if (!ctx) return;
    if (incomeChart) incomeChart.destroy();
    incomeChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['แบบขวด', 'แบบถัง (ซื้อ)', 'แบบถัง (ยืม)'],
            datasets: [{
                label: 'รายได้สรุปตามหมวดหมู่ (บาท)',
                data: [bottle, tBuy, tRent],
                backgroundColor: ['#3498db', '#9b59b6', '#f1c40f'],
                borderRadius: 8
            }]
        },
        options: { responsive: true, plugins: { legend: { display: false } } }
    });
}

const productDisplay = document.getElementById('product-display-area');
const adminProductList = document.getElementById('admin-product-list');
const searchInput = document.getElementById('pSearch');
const qProducts = query(collection(db, "products"), orderBy("createdAt", "desc"));

onSnapshot(qProducts, async (snapshot) => {
    // ดึงโปรโมชั่นเพื่อแสดง Badge หน้าแรก
    let allPromos = [];
    try {
        const promoSnap = await getDocs(collection(db, "promotions"));
        promoSnap.forEach(d => allPromos.push(d.data()));
    } catch (e) { console.log("Promo Load fail"); }

    allProducts = [];
    let countTotal = 0, countBottle = 0, countTankBuy = 0, countTankRent = 0;
    snapshot.forEach((snapshotDoc) => {
        const data = snapshotDoc.data();
        allProducts.push({ id: snapshotDoc.id, ...data });
        countTotal++;
        if (data.category === 'bottle') countBottle++;
        if (data.category === 'tank_buy') countTankBuy++;
        if (data.category === 'tank_rent') countTankRent++;
    });
    updateDashboard(countTotal, countBottle, countTankBuy, countTankRent);
    if (typeof window.filterFinance === 'function') window.filterFinance();
    renderDisplay(allProducts, allPromos);
});

function updateDashboard(total, bottle, tBuy, tRent) {
    if (document.getElementById('dash-total')) document.getElementById('dash-total').innerText = total;
    if (document.getElementById('dash-bottle')) document.getElementById('dash-bottle').innerText = bottle;
    if (document.getElementById('dash-tank-buy')) document.getElementById('dash-tank-buy').innerText = tBuy;
    if (document.getElementById('dash-tank-rent')) document.getElementById('dash-tank-rent').innerText = tRent;
}

function renderDisplay(items, promos = []) {
    let cards = '';
    let rows = '';
    items.forEach((p, index) => {
        if (productDisplay) {
            // ค้นหาโปรโมชั่นที่ดีที่สุดเพื่อแสดงบนป้ายสินค้า
            const matchPromo = promos
                .filter(pr => pr.productName === p.name)
                .sort((a, b) => b.minQty - a.minQty)[0];
            
            let promoBadgeHtml = '';
            if (matchPromo) {
                promoBadgeHtml = `<div class="promo-badge-tag">🎁 ซื้อ ${matchPromo.minQty} ลด ${matchPromo.discountAmount}.-</div>`;
            }

            cards += `
                <div class="product-card" id="card-${p.id}">
                    ${promoBadgeHtml}
                    <div class="product-img-box">
                        <img src="${p.imageUrl}" onerror="this.src='https://via.placeholder.com/300?text=No+Image'">
                    </div>
                    <div class="product-info">
                        <h3>${p.name}</h3>
                        <p style="font-size: 0.85rem; color: #666;">${getCategoryName(p.category)}</p>
                        <span class="price-tag">฿ ${p.price}</span>
                        <div class="qty-selector" style="display: flex; align-items: center; justify-content: center; gap: 15px; margin-bottom: 15px; background: #f9f9f9; padding: 8px; border-radius: 50px;">
                            <button class="btn-qty" onclick="changeQtyHome('${p.name}', -1)">-</button>
                            <span class="qty-display" id="qty-${p.name}" style="font-weight: 600; min-width: 20px;">1</span>
                            <button class="btn-qty" onclick="changeQtyHome('${p.name}', 1)" style="width: 30px; height: 30px; border-radius: 50%; border: none; background: white; color: var(--primary-color); font-weight: bold; cursor: pointer; box-shadow: 0 2px 5px rgba(0,0,0,0.1);">+</button>
                        </div>
                        <div class="btn-group" style="display: flex; flex-direction: column; gap: 8px;">
                            <button class="btn-order" onclick="buyNow('${p.name}', ${p.price}, '${p.imageUrl}')" style="background-color: var(--primary-color); color: var(--white); border: none; width: 100%; padding: 10px; border-radius: 10px; cursor: pointer; font-size: 1rem; font-weight: 600;">สั่งซื้อทันที</button>
                            <button class="btn-cart-add" onclick="addWithQty('${p.name}', ${p.price}, '${p.imageUrl}')" style="background-color: var(--white); color: var(--primary-color); border: 1.5px solid var(--primary-color); padding: 10px; border-radius: 10px; font-weight: 600; cursor: pointer;">🛒 เพิ่มลงตะกร้า</button>
                        </div>
                    </div>
                </div>`;
        }
        if (adminProductList) {
            rows += `
                <tr>
                    <td><img src="${p.imageUrl}" class="img-preview" onerror="this.src='https://via.placeholder.com/70'"></td>
                    <td><strong>${p.name}</strong><br><small style="color: #50C878;">${getCategoryName(p.category)}</small></td>
                    <td>฿${p.price}</td>
                    <td><div class="action-btns">
                        <button onclick="prepareEdit('${p.id}', '${p.name}', '${p.price}', '${p.imageUrl}', '${p.category}')" class="btn-edit">แก้ไข</button>
                        <button onclick="deleteProduct('${p.id}')" class="btn-delete">ลบ</button>
                    </div></td>
                </tr>`;
        }
    });
    if (productDisplay) productDisplay.innerHTML = cards || '<p style="grid-column:1/-1; text-align:center;">ไม่พบข้อมูลสินค้าในขณะนี้</p>';
    if (adminProductList) adminProductList.innerHTML = rows || '<tr><td colspan="4" style="text-align:center;">ไม่พบข้อมูลสินค้า</td></tr>';
}

if (searchInput) {
    searchInput.addEventListener('input', (e) => {
        const searchText = e.target.value.toLowerCase();
        const filteredItems = allProducts.filter(item =>
            item.name.toLowerCase().includes(searchText)
        );
        renderDisplay(filteredItems);
    });
}

const addProductForm = document.getElementById('addProductForm');
if (addProductForm) {
    addProductForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('submitBtn');
        const cancelBtn = document.getElementById('cancelEditBtn');
        const name = document.getElementById('pName').value;
        const price = document.getElementById('pPrice').value;
        const imageUrl = document.getElementById('pImageURL').value;
        const category = document.getElementById('pCategory').value;
        btn.disabled = true;
        btn.innerText = 'กำลังประมวลผลข้อมูล...';
        try {
            if (editId) {
                await updateDoc(doc(db, "products", editId), {
                    name: name, price: price, imageUrl: imageUrl, category: category
                });
                alert('ดำเนินการอัปเดตข้อมูลสินค้าเรียบร้อยแล้ว');
                editId = null;
                if (cancelBtn) cancelBtn.style.display = 'none';
                document.getElementById('form-mode-title').innerText = 'เพิ่มสินค้าใหม่';
                document.getElementById('submitBtn').innerText = 'บันทึกข้อมูลสินค้า';
            } else {
                await addDoc(collection(db, "products"), {
                    name: name, price: price, imageUrl: imageUrl, category: category, createdAt: new Date()
                });
                alert('บันทึกข้อมูลสินค้าใหม่สำเร็จเรียบร้อยแล้ว');
            }
            addProductForm.reset();
        } catch (err) {
            console.error(err);
            alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล: ' + err.message);
        } finally {
            btn.disabled = false;
        }
    });
}

window.prepareEdit = (id, name, price, url, cat) => {
    if (window.location.pathname.includes('admin.html')) {
        window.location.href = 'products.html';
        return;
    }
    document.getElementById('pName').value = name;
    document.getElementById('pPrice').value = price;
    document.getElementById('pImageURL').value = url;
    document.getElementById('pCategory').value = cat || '';
    editId = id;
    document.getElementById('form-mode-title').innerText = 'แก้ไขข้อมูลสินค้า: ' + name;
    document.getElementById('submitBtn').innerText = 'บันทึกการแก้ไขข้อมูล';
    const cancelBtn = document.getElementById('cancelEditBtn');
    if (cancelBtn) cancelBtn.style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

const cancelEditBtn = document.getElementById('cancelEditBtn');
if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', () => {
        editId = null;
        addProductForm.reset();
        cancelEditBtn.style.display = 'none';
        document.getElementById('form-mode-title').innerText = 'เพิ่มสินค้าใหม่';
        document.getElementById('submitBtn').innerText = 'บันทึกข้อมูลสินค้า';
    });
}

window.deleteProduct = async (id) => {
    if (confirm('ยืนยันการลบข้อมูลผลิตภัณฑ์รายการนี้หรือไม่?')) {
        try {
            await deleteDoc(doc(db, "products", id));
            alert('ดำเนินการลบข้อมูลเรียบร้อยแล้ว');
        } catch (err) {
            alert('ไม่สามารถดำเนินการลบข้อมูลได้: ' + err.message);
        }
    }
};

window.logout = function () {
    if (confirm('คุณต้องการออกจากระบบใช่หรือไม่?')) {
        localStorage.clear();
        alert('ออกจากระบบสำเร็จเรียบร้อยแล้ว');
        window.location.href = 'login.html';
    }
}

const userListArea = document.getElementById('user-list-area');
const userSearchInput = document.getElementById('userSearch');
let allUsers = [];

if (userListArea) {
    const qUsers = query(collection(db, "users"), orderBy("createdAt", "desc"));
    onSnapshot(qUsers, (snapshot) => {
        allUsers = [];
        snapshot.forEach((doc) => {
            allUsers.push({ id: doc.id, ...doc.data() });
        });
        renderUserList(allUsers);
    });
}

async function renderUserList(users) {
    let rows = '';
    for (const u of users) {
        let avatarHtml = '';
        const userImg = u.avatarUrl || u.profileImg || u.image || ""; 
        
        if (userImg !== "" && userImg !== null) {
            avatarHtml = `<div class="user-avatar"><img src="${userImg}" onerror="this.src='https://ui-avatars.com/api/?name=${u.username}&background=50C878&color=fff'"></div>`;
        } else {
            const firstLetter = u.username ? u.username.charAt(0).toUpperCase() : '?';
            avatarHtml = `<div class="user-avatar">${firstLetter}</div>`;
        }

        let userArea = '<span style="color:#ccc;">ไม่ระบุ</span>';
        try {
            const qAddr = query(collection(db, "addresses"), where("userPhone", "==", u.phone), limit(1));
            const addrSnap = await getDocs(qAddr);
            if (!addrSnap.empty) {
                const addrData = addrSnap.docs[0].data();
                userArea = `อ.${cleanName(addrData.amphoe)}`; 
            }
        } catch (e) {
            console.error("Error fetching user area:", e);
        }

        const deleteBtnHtml = u.role === 'admin' 
            ? `<span style="color: #a0aec0; font-size: 0.75rem; font-weight:400;">(ADMIN)</span>` 
            : `<button onclick="deleteUser('${u.id}')" class="btn-delete-user">ลบ</button>`;

        const pendingTanks = await window.calculateUserTanks(u.phone);
        const tankStyle = pendingTanks > 0 ? 'style="color: #e74c3c; font-weight: 600;"' : 'style="color:#ccc;"';

        rows += `
            <tr>
                <td style="display: flex; justify-content: center; padding-top:15px;">${avatarHtml}</td>
                <td>
                    <strong style="color:var(--dark-bg);">${u.username || 'ไม่ระบุ'}</strong><br>
                    <small style="color:#888;">📞 ${u.phone || '-'}</small>
                </td>
                <td><span style="font-size:0.85rem; color:#666;">${userArea}</span></td>
                <td style="text-align: center;"><span ${tankStyle}>${pendingTanks} ใบ</span></td>
                <td style="font-size: 0.8rem; color: #718096;">
                    ${u.createdAt && u.createdAt.toDate ? u.createdAt.toDate().toLocaleString('th-TH') : '-'}
                </td>
                <td>
                    <div class="action-btns">
                        <button onclick="viewUserDetail('${u.username}', '${u.phone}')" class="btn-detail">ดู/แก้ไข</button>
                        ${deleteBtnHtml}
                    </div>
                </td>
            </tr>`;
    }
    if(userListArea) userListArea.innerHTML = rows;
}

if (userSearchInput) {
    userSearchInput.addEventListener('input', (e) => {
        const text = e.target.value.toLowerCase();
        const filtered = allUsers.filter(u =>
            (u.username && u.username.toLowerCase().includes(text)) ||
            (u.phone && u.phone.toLowerCase().includes(text))
        );
        renderUserList(filtered);
    });
}

window.deleteUser = async (id) => {
    if (confirm('ยืนยันการดำเนินการลบบัญชีผู้ใช้งานรายนี้ออกจากระบบหรือไม่?')) {
        try {
            await deleteDoc(doc(db, "users", id));
            alert('ดำเนินการลบบัญชีผู้ใช้งานสำเร็จเรียบร้อยแล้ว');
        } catch (err) {
            alert('เกิดข้อผิดพลาด ไม่สามารถดำเนินการได้: ' + err.message);
        }
    }
};

window.viewUserDetail = async (username, phone) => {
    if (document.getElementById('mUserTitle')) document.getElementById('mUserTitle').innerText = `รายละเอียดสมาชิก: คุณ ${username}`;
    const historyBody = document.getElementById('mOrderHistory');
    const addressArea = document.getElementById('mUserAddressArea');
    if (historyBody) historyBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">กำลังเรียกดูข้อมูลประวัติ...</td></tr>';
    if (addressArea) addressArea.innerHTML = 'กำลังเรียกดูข้อมูลที่อยู่...';
    let totalSpent = 0, totalRent = 0, orderRows = '';
    try {
        const qAddr = query(collection(window.db, "addresses"), where("userPhone", "==", phone));
        const addrSnap = await getDocs(qAddr);
        let addrHtml = '';
        addrSnap.forEach(doc => {
            const addr = doc.data();
            addrHtml += `<div style="margin-bottom:8px;">📍 <strong>${addr.addressName}:</strong> อ.${cleanName(addr.amphoe)} ต.${cleanName(addr.tambon)} ${addr.addressDetail}</div>`;
        });
        if (addressArea) addressArea.innerHTML = addrHtml || '<span style="color:#888;">ไม่พบข้อมูลที่อยู่ที่บันทึกไว้</span>';
        const qOrd = query(collection(window.db, "orders"), where("customerPhone", "==", phone), orderBy("createdAt", "desc"));
        const querySnapshot = await getDocs(qOrd);
        querySnapshot.forEach((doc) => {
            const ord = doc.data();
            let dateStr = '-';
            if (ord.createdAt) {
                if (typeof ord.createdAt.toDate === 'function') {
                    dateStr = ord.createdAt.toDate().toLocaleString('th-TH');
                } else {
                    dateStr = new Date(ord.createdAt).toLocaleString('th-TH');
                }
            }
            const date = dateStr;
            const price = parseFloat(ord.totalPrice) || 0;
            totalSpent += price;
            if (ord.items) {
                ord.items.forEach(item => {
                    if (item.name.includes('ยืม')) {
                        totalRent += parseInt(item.qty || 0);
                    }
                });
            }
            orderRows += `<tr><td style="padding:12px;">${date}</td><td style="padding:12px;">${ord.productName || 'รายการสั่งซื้อ'}</td><td style="padding:12px; text-align:right;">฿${price.toLocaleString()}</td><td style="padding:12px; text-align:center;">${ord.status === 'pending' ? 'รอดำเนินการ' : 'สำเร็จ'}</td></tr>`;
        });
        if (document.getElementById('mTotalSpent')) document.getElementById('mTotalSpent').innerText = `฿ ${totalSpent.toLocaleString()}`;
        if (document.getElementById('mTankStatus')) document.getElementById('mTankStatus').innerText = `${totalRent} ใบ`;
        if (historyBody) historyBody.innerHTML = orderRows || '<tr><td colspan="4" style="text-align:center; padding: 30px; color: #a0aec0;">ไม่พบข้อมูลประวัติการสั่งซื้อ</td></tr>';
        if (document.getElementById('userDetailModal')) document.getElementById('userDetailModal').style.display = 'block';
    } catch (err) {
        alert('ไม่สามารถเรียกดูข้อมูลรายละเอียดได้: ' + err.message);
    }
};

window.closeUserModal = () => {
    if (document.getElementById('userDetailModal')) document.getElementById('userDetailModal').style.display = 'none';
};

// --- ส่วนสมัครสมาชิก ---
const registerForm = document.getElementById('registerForm');
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('regUsername').value;
        const phone = document.getElementById('regPhone').value;
        const password = document.getElementById('regPassword').value;
        const confirmPassword = document.getElementById('regConfirmPassword').value;
        const regBtn = document.getElementById('regBtn');

        if (password !== confirmPassword) {
            alert('ข้อมูลรหัสผ่านไม่ตรงกัน');
            return;
        }
        if (password.length < 6) {
            alert('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
            return;
        }

        regBtn.disabled = true;
        regBtn.innerText = 'กำลังบันทึก...';

        try {
            const q = query(collection(db, "users"), where("phone", "==", phone));
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
                alert('หมายเลขโทรศัพท์นี้ถูกใช้งานแล้ว');
                regBtn.disabled = false;
                regBtn.innerText = 'สมัครสมาชิก';
                return;
            }

            await addDoc(collection(db, "users"), {
                username: username,
                phone: phone,
                password: password,
                role: 'customer',
                avatarUrl: 'https://cdn-icons-png.flaticon.com/512/149/149071.png',
                createdAt: new Date()
            });

            alert('สมัครสมาชิกสำเร็จ');
            window.location.href = 'login.html';

        } catch (err) {
            alert('เกิดข้อผิดพลาด: ' + err.message);
        } finally {
            regBtn.disabled = false;
            regBtn.innerText = 'สมัครสมาชิก';
        }
    });
}

// --- ส่วนเข้าสู่ระบบ ---
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const userInput = document.getElementById('loginUser').value;
        const passwordInput = document.getElementById('loginPassword').value;
        const rememberMe = document.getElementById('rememberMe').checked;
        const btnLogin = document.getElementById('btnLoginSubmit');

        btnLogin.disabled = true;
        btnLogin.innerText = 'กำลังตรวจสอบข้อมูล...';
        try {
            const q = query(collection(db, "users"));
            const querySnapshot = await getDocs(q);
            let userFound = null;
            querySnapshot.forEach((doc) => {
                const userData = doc.data();
                if ((userData.username === userInput || userData.phone === userInput) && userData.password === passwordInput) {
                    userFound = { id: doc.id, ...userData };
                }
            });
            if (userFound) {
                if (rememberMe) {
                    localStorage.setItem('rememberedUser', userInput);
                } else {
                    localStorage.removeItem('rememberedUser');
                }
                localStorage.setItem('userRole', userFound.role);
                localStorage.setItem('userName', userFound.username);
                localStorage.setItem('userPhone', userFound.phone || '');
                localStorage.setItem('isLoggedIn', 'true');
                localStorage.setItem('userAvatar', userFound.avatarUrl || 'https://cdn-icons-png.flaticon.com/512/149/149071.png');
                if (userFound.role === 'admin') {
                    window.location.href = 'admin.html';
                } else {
                    window.location.href = 'home.html';
                }
            } else {
                alert('ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง');
            }
        } catch (err) {
            console.error("Login Error:", err);
            alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
        } finally {
            btnLogin.disabled = false;
            btnLogin.innerText = 'เข้าสู่ระบบ';
        }
    });
}

function updateUIProfile() {
    const avatarImg = document.getElementById('userAvatar');
    const nameDisplay = document.getElementById('displayUserName');
    if (avatarImg && localStorage.getItem('userAvatar')) {
        avatarImg.src = localStorage.getItem('userAvatar');
    }
    if (nameDisplay && localStorage.getItem('userName')) {
        nameDisplay.innerText = "คุณ " + localStorage.getItem('userName');
    }
}
updateUIProfile();

const uploadInput = document.getElementById('uploadAvatar');
const saveProfileBtn = document.getElementById('saveProfileBtn');
if (uploadInput) {
    uploadInput.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 1048576) {
                alert("ขออภัย ขนาดไฟล์รูปภาพเกินกำหนดที่ระบบรองรับ (ไม่เกิน 1MB)");
                return;
            }
            const reader = new FileReader();
            reader.onload = function (event) {
                const base64String = event.target.result;
                const pLargeAvatar = document.getElementById('pLargeAvatar');
                if (pLargeAvatar) pLargeAvatar.src = base64String;
                if (saveProfileBtn) saveProfileBtn.style.display = 'block';
            };
            reader.readAsDataURL(file);
        }
    });
}

if (saveProfileBtn) {
    saveProfileBtn.addEventListener('click', async () => {
        const pLargeAvatar = document.getElementById('pLargeAvatar');
        if (!pLargeAvatar) return;
        const newAvatar = pLargeAvatar.src;
        const phone = localStorage.getItem('userPhone');
        saveProfileBtn.disabled = true;
        saveProfileBtn.innerText = "กำลังดำเนินการบันทึก...";
        try {
            const q = query(collection(db, "users"), where("phone", "==", phone));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const userDocId = querySnapshot.docs[0].id;
                await updateDoc(doc(db, "users", userDocId), { avatarUrl: newAvatar });
                localStorage.setItem('userAvatar', newAvatar);
                alert("ดำเนินการอัปเดตข้อมูลรูปโปรไฟล์เรียบร้อยแล้ว");
                saveProfileBtn.style.display = 'none';
                updateUIProfile();
            }
        } catch (err) {
            console.error(err);
            alert("ไม่สามารถดำเนินการบันทึกข้อมูลได้ในขณะนี้: " + err.message);
        } finally {
            saveProfileBtn.disabled = false;
            saveProfileBtn.innerText = "บันทึกข้อมูลรูปโปรไฟล์";
        }
    });
}

let cart = JSON.parse(localStorage.getItem('userCart')) || [];

window.updateCartBadge = () => {
    const cartData = JSON.parse(localStorage.getItem('userCart')) || [];
    const count = cartData.reduce((sum, item) => sum + item.qty, 0);
    const badge = document.getElementById('cartCount');
    if (badge) badge.innerText = count;
};

window.addToCart = (pName, pPrice, pQty = 1, pImageUrl = '') => {
    const found = cart.find(item => item.name === pName);
    if (found) {
        found.qty += parseInt(pQty);
    } else {
        cart.push({
            name: pName,
            price: parseFloat(pPrice),
            qty: parseInt(pQty),
            imageUrl: pImageUrl
        });
    }
    localStorage.setItem('userCart', JSON.stringify(cart));
    window.updateCartBadge();
    if (typeof renderCart === 'function') renderCart();
};

// 🌟 [ปรับปรุงใหม่] ระบบคำนวณตะกร้าสินค้าพร้อมระบบโปรโมชั่น (Tiered Logic) 🌟
window.renderCart = async () => {
    const cartArea = document.getElementById('cart-list');
    const totalArea = document.getElementById('grand-total');
    if (!cartArea) return;
    if (cart.length === 0) {
        cartArea.innerHTML = '<p style="text-align: center; color: #888; padding: 20px;">ไม่มีรายการผลิตภัณฑ์ในตะกร้าสินค้า</p>';
        if (totalArea) totalArea.innerText = '฿ 0';
        return;
    }

    let allPromos = [];
    try {
        const promoSnap = await getDocs(collection(db, "promotions"));
        promoSnap.forEach(d => allPromos.push({ id: d.id, ...d.data() }));
    } catch (e) { console.error("Promotion load error:", e); }

    let html = '';
    let subTotal = 0;
    let totalDiscount = 0;

    cart.forEach((item, index) => {
        const itemTotal = item.price * item.qty;
        subTotal += itemTotal;

        // 🌟 แก้ไข: กรองโปรฯ ที่ตรงกับสินค้าและจำนวนถึงเกณฑ์ แล้วเรียงเอา minQty สูงสุด (ลดเยอะสุด) มาใช้
        const matchPromo = allPromos
            .filter(p => p.productName === item.name && item.qty >= parseInt(p.minQty))
            .sort((a, b) => parseInt(b.minQty) - parseInt(a.minQty))[0];

        let promoInfo = '';
        if (matchPromo) {
            const discount = parseFloat(matchPromo.discountAmount);
            totalDiscount += discount;
            promoInfo = `<div style="color: #10b981; font-size: 0.8rem; margin-top: 4px;">✨ ${matchPromo.promoName} (-฿${discount})</div>`;
        }

        html += `
            <div class="cart-item">
                <img src="${item.imageUrl || 'https://via.placeholder.com/70'}" class="item-img" onerror="this.src='https://via.placeholder.com/70'">
                <div class="item-info">
                    <strong>${item.name}</strong>
                    <small>฿${item.price.toLocaleString()} x ${item.qty}</small>
                    ${promoInfo}
                </div>
                <div class="item-qty-controls">
                    <button class="btn-qty" onclick="updateQty(${index}, -1)">-</button>
                    <span>${item.qty}</span>
                    <button class="btn-qty" onclick="updateQty(${index}, 1)">+</button>
                </div>
                <div class="item-total-price">฿${itemTotal.toLocaleString()}</div>
                <button class="btn-remove-item" onclick="updateQty(${index}, -${item.qty})" style="background: #fff5f5; color: #ff4757; border: none; width: 35px; height: 35px; border-radius: 10px; cursor: pointer; font-size: 1.1rem; display: flex; align-items: center; justify-content: center; margin-left: 10px;" title="นำรายการออก">
                    <svg viewBox="0 0 24 24" style="width:18px; height:18px; fill:currentColor;"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"></path></svg>
                </button>
            </div>`;
    });

    const grandTotal = subTotal - totalDiscount;
    cartArea.innerHTML = html;

    if (totalArea) {
        if (totalDiscount > 0) {
            totalArea.innerHTML = `
                <div style="font-size: 0.85rem; color: #888; text-align: right;">รวมเป็นเงิน: ฿${subTotal.toLocaleString()}</div>
                <div style="font-size: 0.85rem; color: #ef4444; text-align: right;">ส่วนลดโปรโมชั่น: -฿${totalDiscount.toLocaleString()}</div>
                <div style="font-size: 1.5rem; font-weight: 700; color: #1e3a8a; text-align: right;">ยอดสุทธิ: ฿${grandTotal.toLocaleString()}</div>
            `;
        } else {
            totalArea.innerText = `฿ ${grandTotal.toLocaleString()}`;
        }
    }
    
    localStorage.setItem('lastOrderAmount', grandTotal);
    localStorage.setItem('currentOrderDiscount', totalDiscount);
};

window.updateQty = (index, change) => {
    cart[index].qty += change;
    if (cart[index].qty <= 0) {
        cart.splice(index, 1);
    }
    localStorage.setItem('userCart', JSON.stringify(cart));
    window.updateCartBadge();
    renderCart();
};

window.processOrder = async () => {
    if (cart.length === 0) { alert('ขออภัย ไม่มีรายการผลิตภัณฑ์ในตะกร้าสินค้า'); return; }

    const paymentOption = document.querySelector('input[name="payment"]:checked');
    if (!paymentOption) { alert('กรุณาเลือกรูปแบบการชำระเงินเพื่อดำเนินการต่อ'); return; }

    const addrOption = document.querySelector('input[name="selectedAddress"]:checked');
    if (!addrOption) { alert('กรุณาเลือกที่อยู่จัดส่งสินค้า'); return; }

    const addrFullText = addrOption.value;
    const dateInput = document.getElementById('delivery-date');
    const periodInput = document.getElementById('delivery-time-period');
    
    const deliveryDate = dateInput ? dateInput.value : "";
    const deliveryPeriod = periodInput ? periodInput.value : "";
    const lat = document.getElementById('order-lat')?.value || "";
    const lng = document.getElementById('order-lng')?.value || "";
    const note = document.getElementById('order-note')?.value || "";

    const amphoeMatch = addrFullText.match(/อ\.(.*?)\s/);
    const tambonMatch = addrFullText.match(/ต\.(.*?):/);
    const orderAmphoe = cleanName(amphoeMatch ? amphoeMatch[1] : "ไม่ระบุ");
    const orderTambon = cleanName(tambonMatch ? tambonMatch[1] : "ไม่ระบุ");

    const paymentType = paymentOption.value;
    const grandTotal = parseFloat(localStorage.getItem('lastOrderAmount'));
    const totalDiscount = parseFloat(localStorage.getItem('currentOrderDiscount') || 0);

    const customerName = localStorage.getItem('userName');
    const customerPhone = localStorage.getItem('userPhone');

    if (confirm('ยืนยันการทำรายการสั่งซื้อน้ำดื่ม ธ.ไ.วัง หรือไม่?')) {
        try {
            await addDoc(collection(db, "orders"), {
                customerName: customerName,
                customerPhone: customerPhone,
                address: addrFullText,
                customerNote: note,
                deliveryDate: deliveryDate,
                deliveryPeriod: deliveryPeriod,
                location: { lat: lat, lng: lng },
                amphoe: orderAmphoe,
                tambon: orderTambon,
                productName: cart.map(item => `${item.name} (${item.qty})`).join(', '),
                items: cart,
                totalPrice: grandTotal,
                discountAmount: totalDiscount, // 🌟 บันทึกยอดส่วนลดลงใน Firestore
                paymentMethod: paymentType === 'cod' ? 'เก็บเงินปลายทาง' : 'ชำระผ่านการสแกน QR Code',
                paymentStatus: paymentType === 'cod' ? 'รอชำระปลายทาง' : 'ยังไม่ชำระ',
                status: 'pending',
                createdAt: new Date()
            });

            localStorage.removeItem('userCart');
            localStorage.removeItem('currentOrderDiscount');
            cart = [];
            window.updateCartBadge();

            if (paymentType === 'qr') {
                localStorage.setItem('lastOrderAmount', grandTotal);
                window.location.href = 'User_Payment.html';
            } else {
                alert('การทำรายการสั่งซื้อเสร็จสมบูรณ์');
                window.location.href = 'home.html';
            }
        } catch (err) {
            console.error("Order Error:", err);
            alert('เกิดข้อผิดพลาดในการทำรายการสั่งซื้อ: ' + err.message);
        }
    }
};

window.loadUserAddresses = () => {
    const addrListDiv = document.getElementById('addressList');
    const orderAddrDiv = document.getElementById('orderAddressList');
    const phone = localStorage.getItem('userPhone');
    if (!phone || (!addrListDiv && !orderAddrDiv)) return;
    try {
        const qAddrQuery = query(collection(db, "addresses"), where("userPhone", "==", phone));
        onSnapshot(qAddrQuery, (snapshot) => {
            let listHtml = '', selectHtml = '';
            snapshot.forEach((docSnap) => {
                const addr = docSnap.data();
                const addrId = docSnap.id;
                const amphoeVal = cleanName(addr.amphoe);
                const tambonVal = cleanName(addr.tambon);

                listHtml += `<div class="address-item" style="background: #f9f9f9; padding: 15px; border-radius: 12px; margin-bottom: 10px; position: relative; border-left: 5px solid var(--primary-color); text-align: left;">
                                <strong>${addr.addressName} (อ.${amphoeVal} ต.${tambonVal})</strong>
                                <div class="address-actions" style="position: absolute; top: 12px; right: 12px; display: flex; gap: 12px;">
                                    <button class="btn-edit-small" onclick="prepareEditAddress('${addrId}', '${addr.addressName}', '${tambonVal}', '${addr.addressDetail}', '${amphoeVal}')" style="background: none; border: none; color: #3498db; cursor: pointer; font-size: 0.85rem; font-weight: 600;">แก้ไข</button>
                                    <button class="btn-del-small" onclick="deleteAddress('${addrId}')" style="background: none; border: none; color: #ff4757; cursor: pointer; font-size: 0.85rem; font-weight: 600;">ลบ</button>
                                </div>
                                <div style="font-size: 0.9rem; color: #666; margin-top: 5px;">${addr.addressDetail}</div>
                            </div>`;
                selectHtml += `<label style="display: block; margin-bottom: 10px; border: 1.5px solid #eee; padding: 12px; border-radius: 12px; cursor: pointer; background: #fff;">
                                    <input type="radio" name="selectedAddress" value="อ.${amphoeVal} ต.${tambonVal}: ${addr.addressDetail}" required style="margin-right: 10px;">
                                    <strong>${addr.addressName}</strong>: อ.${amphoeVal} ต.${tambonVal} ${addr.addressDetail}
                                </label>`;
            });
            if (addrListDiv) addrListDiv.innerHTML = listHtml || '<p style="text-align:center; color:#aaa; font-size:0.85rem; padding: 10px;">ไม่พบข้อมูลที่อยู่ที่บันทึกไว้ในระบบ</p>';
            if (orderAddrDiv) {
                orderAddrDiv.innerHTML = selectHtml || '<p style="color:#e74c3c; font-size:0.85rem; padding: 10px;">* ไม่พบข้อมูลที่อยู่จัดส่ง กรุณาเพิ่มข้อมูลผ่านเมนูข้อมูลส่วนตัว</p>';
                if (document.getElementById('noAddressWarn')) document.getElementById('noAddressWarn').style.display = snapshot.empty ? 'block' : 'none';
            }
        });
    } catch (err) { console.error("Query Error:", err); }
};

window.saveNewAddress = async () => {
    const nameInput = document.getElementById('addrName');
    const amphoeSelect = document.getElementById('addrAmphoe');
    const amphoeOther = document.getElementById('addrAmphoeOther');
    const tambonSelect = document.getElementById('addrTambonSelect');
    const tambonInput = document.getElementById('addrTambonInput');
    const detailInput = document.getElementById('addrDetail');
    const phone = localStorage.getItem('userPhone');

    let rawAmphoe = amphoeSelect.value === 'อื่นๆ' ? amphoeOther.value : amphoeSelect.value;
    let rawTambon = amphoeSelect.value === 'อื่นๆ' ? tambonInput.value : tambonSelect.value;
    let finalAmphoe = cleanName(rawAmphoe);
    let finalTambon = cleanName(rawTambon);

    if (!nameInput.value || !finalAmphoe || !finalTambon || !detailInput.value) {
        alert("กรุณาระบุข้อมูลให้ครบถ้วน");
        return;
    }

    try {
        const addrData = {
            userPhone: phone,
            addressName: nameInput.value,
            amphoe: finalAmphoe,
            tambon: finalTambon,
            addressDetail: detailInput.value,
            fullAddress: `อ.${finalAmphoe} ต.${finalTambon} ${detailInput.value}`,
            updatedAt: new Date()
        };

        if (window.editAddressId) {
            await updateDoc(doc(db, "addresses", window.editAddressId), addrData);
        } else {
            addrData.createdAt = new Date();
            await addDoc(collection(db, "addresses"), addrData);
        }
        nameInput.value = ""; if (amphoeOther) amphoeOther.value = ""; if (tambonInput) tambonInput.value = "";
        window.editAddressId = null;
        if (typeof window.hideAddressForm === 'function') window.hideAddressForm();
    } catch (err) { alert("เกิดข้อผิดพลาด"); }
};

window.deleteAddress = async (id) => {
    if (confirm("ยืนยันการลบที่อยู่จัดส่งนี้ออกจากระบบหรือไม่?")) {
        try { await deleteDoc(doc(db, "addresses", id)); }
        catch (err) { alert("ขออภัย ไม่สามารถดำเนินการได้"); }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    window.updateCartBadge();
    if (window.location.pathname.includes('User_Order.html')) {
        window.renderCart();
        window.loadUserAddresses();
    }
    if (window.location.pathname.includes('User_profile.html')) {
        window.loadUserAddresses();
    }
    if (window.location.pathname.includes('admin_notification.html')) {
        if (typeof window.clearNotifyBadge === 'function') window.clearNotifyBadge();
    }
});

let currentStatusTab = 'all';

window.switchStatusTab = (status) => {
    currentStatusTab = status;
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
        tab.classList.remove('active');
        if (tab.getAttribute('onclick').includes(`'${status}'`)) {
            tab.classList.add('active');
        }
    });
    window.filterOrders();
};

window.filterOrders = () => {
    const selectedZone = document.getElementById('filterTambon').value;
    const rows = document.querySelectorAll('.order-row');
    rows.forEach(row => {
        const rowZone = cleanName(row.getAttribute('data-zone'));
        const rowStatus = row.getAttribute('data-status');
        const zoneMatch = (selectedZone === "all" || rowZone === cleanName(selectedZone));
        const statusMatch = (currentStatusTab === "all" || rowStatus === currentStatusTab);
        row.style.display = (zoneMatch && statusMatch) ? "" : "none";
    });
};

async function loadNotificationComponent() {
    const sidebar = document.querySelector('.sidebar');
    if (sidebar && !document.getElementById('notificationMenu')) {
        const bellHtml = `
            <a href="admin_notification.html" id="notificationMenu" class="menu-item" style="position: relative; background-color: rgba(255, 255, 255, 0.05); margin-bottom: 20px; border: 1px solid rgba(80, 200, 120, 0.2);">
                <span>🔔</span> <span>การแจ้งเตือนระบบ</span>
                <div id="bellBadge" style="display: none; position: absolute; top: -5px; left: 28px; background-color: #ff4757; color: white; border-radius: 50px; padding: 2px 8px; font-size: 10px; font-weight: bold; border: 2px solid #1a253a; box-shadow: 0 2px 4px rgba(0,0,0,0.2);">0</div>
            </a>`;
        const brandLogo = sidebar.querySelector('h2');
        if (brandLogo) { brandLogo.insertAdjacentHTML('afterend', bellHtml); }
    }
}

let firstLoadNotify = true;
if (window.location.pathname.includes('admin.html') ||
    window.location.pathname.includes('orders.html') ||
    window.location.pathname.includes('products.html') ||
    window.location.pathname.includes('driver.html') ||
    window.location.pathname.includes('admin_users.html')) {
    loadNotificationComponent();
    const qNotify = query(collection(db, "orders"), orderBy("createdAt", "desc"));
    onSnapshot(qNotify, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === "added" && !firstLoadNotify) { showOrderNotification(change.doc.data()); }
        });
        firstLoadNotify = false;
    });
    const savedCount = localStorage.getItem('admin_notify_count');
    if (savedCount && savedCount !== '0') {
        const badge = document.getElementById('bellBadge');
        if (badge) { badge.innerText = savedCount; badge.style.display = 'block'; }
    }
}

function showOrderNotification(orderData) {
    const badge = document.getElementById('bellBadge'), navMenu = document.getElementById('notificationMenu'), sound = document.getElementById('orderSound');
    let currentCount = parseInt(localStorage.getItem('admin_notify_count') || '0');
    currentCount++;
    localStorage.setItem('admin_notify_count', currentCount.toString());
    if (badge) { badge.innerText = currentCount; badge.style.display = 'block'; }
    if (navMenu) navMenu.classList.add('ring-animation');
    if (sound) sound.play().catch(e => console.log("รอเสียง..."));
}

window.clearNotifyBadge = () => {
    localStorage.setItem('admin_notify_count', '0');
    const badge = document.getElementById('bellBadge'), navMenu = document.getElementById('notificationMenu');
    if (badge) { badge.style.display = 'none'; badge.innerText = '0'; }
    if (navMenu) navMenu.classList.remove('ring-animation');
};

window.changeQtyHome = (name, delta) => {
    const el = document.getElementById(`qty-${name}`);
    if (el) {
        let current = parseInt(el.innerText);
        current += delta;
        if (current < 1) current = 1;
        el.innerText = current;
    }
};

window.buyNow = (name, price, img) => {
    const qtyEl = document.getElementById(`qty-${name}`);
    const qty = qtyEl ? parseInt(qtyEl.innerText) : 1;
    window.addToCart(name, price, qty, img);
    window.location.href = 'User_Order.html';
};

window.addWithQty = (name, price, img) => {
    const qtyInput = document.getElementById(`qty-${name}`);
    const qty = qtyInput ? parseInt(qtyInput.innerText) : 1;
    window.addToCart(name, price, qty, img);
};

// --- จัดการโปรโมชั่น (CRUD) ---
window.savePromotion = async (data) => {
    try {
        await addDoc(collection(db, "promotions"), {
            ...data,
            createdAt: new Date()
        });
        alert("บันทึกโปรโมชั่นเรียบร้อย");
        location.reload();
    } catch (e) { console.error(e); }
};

window.deletePromotion = async (id) => {
    if(confirm("ลบโปรโมชั่นนี้ใช่ไหม?")) {
        await deleteDoc(doc(db, "promotions", id));
        alert("ลบเรียบร้อย");
    }
};