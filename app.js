import { db } from './idb.js';
import { Scanner } from './scanner.js';
import { sync } from './sync.js';

// State
let currentTab = 'tab-home';
let currentStation = 'breakfast';
let homeScanner = null;
let attendanceScanner = null;
let attendanceChart = null;

// DOM Elements
const els = {
    tabs: document.querySelectorAll('.tab-content'),
    navBtns: document.querySelectorAll('.nav-btn'),
    status: document.getElementById('status-indicator'),
    scanResult: document.getElementById('scan-result'),
    regQrId: document.getElementById('reg-qr-id'),
    regName: document.getElementById('reg-name'),
    regEmail: document.getElementById('reg-email'),
    linkForm: document.getElementById('link-form'),
    stationBtns: document.querySelectorAll('.station-btn'),
    attendanceResult: document.getElementById('attendance-result'),
    reportTableBody: document.querySelector('#report-table tbody'),
    totalParticipants: document.getElementById('total-participants'),
    totalScans: document.getElementById('total-scans'),
    btnExport: document.getElementById('btn-export')
};

// --- Initialization ---
async function init() {
    updateOnlineStatus();
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);

    setupNavigation();
    setupRegistration();
    setupAttendance();
    setupReports();
    setupDynamicEvents();

    // Start Home Scanner by default
    startHomeScanner();

    // Check for HTTPS
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        const msg = "⚠️ Camera requires HTTPS! Please deploy to GitHub Pages or use localhost.";
        els.scanResult.innerHTML = `<div style="color:red; font-weight:bold; border:1px solid red; padding:10px;">${msg}</div>`;
        alert(msg);
    }

    // Initialize Sync
    sync.init();
    window.addEventListener('data-updated', () => {
        if (currentTab === 'tab-reports') loadReports();
    });
}

function updateOnlineStatus() {
    if (navigator.onLine) {
        els.status.textContent = 'ONLINE';
        els.status.className = 'online';
    } else {
        els.status.textContent = 'OFFLINE';
        els.status.className = 'offline';
    }
}

// --- Navigation ---
function setupNavigation() {
    els.navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.target;
            switchTab(target);
        });
    });
}

async function switchTab(tabId) {
    // Update UI
    els.navBtns.forEach(b => b.classList.remove('active'));
    document.querySelector(`[data-target="${tabId}"]`).classList.add('active');

    els.tabs.forEach(t => t.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');

    currentTab = tabId;

    // Handle Scanners
    try {
        if (homeScanner) await homeScanner.stop();
        if (attendanceScanner) await attendanceScanner.stop();
    } catch (e) {
        console.error("Error stopping previous scanner", e);
    }

    if (tabId === 'tab-home') {
        startHomeScanner();
    } else if (tabId === 'tab-attendance') {
        startAttendanceScanner();
    }

    // Refresh Reports
    if (tabId === 'tab-reports') {
        loadReports();
    }
}

// --- Home / Scan Logic ---
async function startHomeScanner() {
    if (!homeScanner) {
        homeScanner = new Scanner('reader', onHomeScan);
    }
    await homeScanner.start();
}

async function onHomeScan(qrCode) {
    els.scanResult.innerHTML = `Scanned: <span style="color:var(--cyan)">${qrCode}</span>`;

    // Check if participant exists
    const p = await db.getParticipant(qrCode);

    if (p) {
        els.scanResult.innerHTML += `<br>✅ Found: ${p.name}`;
    } else {
        els.scanResult.innerHTML += `<br>⚠️ New ID. Redirecting to Link...`;
        // Auto-fill registration
        els.regQrId.value = qrCode;
        // Auto-switch to register tab
        setTimeout(() => {
            switchTab('tab-register');
        }, 500); // Small delay for user to see "New ID" message
    }
}

// --- Registration Logic ---
function setupRegistration() {
    els.linkForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const qrId = els.regQrId.value;
        const name = els.regName.value;
        const email = els.regEmail.value;

        if (!qrId) {
            alert('Please scan a QR code first');
            return;
        }

        const p = { qrId, name, email, linked: true };
        await db.saveParticipant(p);
        sync.pushParticipant(p); // Sync to cloud

        alert(`Linked ${name} to ${qrId}`);
        els.linkForm.reset();
        els.regQrId.value = ''; // Clear ID
    });
}

// --- Attendance Logic ---
function setupAttendance() {
    els.stationBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            els.stationBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentStation = btn.dataset.event;
            els.attendanceResult.textContent = `Station: ${currentStation.toUpperCase()} - Ready to scan`;
        });
    });
}

async function startAttendanceScanner() {
    if (!attendanceScanner) {
        attendanceScanner = new Scanner('attendance-reader', onAttendanceScan);
    }
    await attendanceScanner.start();
}

async function onAttendanceScan(qrCode) {
    const p = await db.getParticipant(qrCode);

    if (!p) {
        els.attendanceResult.innerHTML = `<span style="color:red">❌ Unknown ID: ${qrCode}</span>`;
        return;
    }

    // Check if already served
    const existing = await db.getAttendance(qrCode, currentStation);
    if (existing) {
        const time = new Date(existing.timestamp).toLocaleTimeString();
        els.attendanceResult.innerHTML = `<span style="color:orange">⚠️ Already Served: ${p.name} at ${time}</span>`;
    } else {
        // Mark attendance
        const record = {
            qrId: qrCode,
            event: currentStation,
            timestamp: Date.now(),
            status: true
        };
        await db.markAttendance(record);
        sync.pushAttendance(record); // Sync to cloud

        els.attendanceResult.innerHTML = `<span style="color:#0f0">✅ SERVED: ${p.name}</span>`;
    }
}

// --- Dynamic Events Logic ---
function setupDynamicEvents() {
    const btnAdd = document.getElementById('btn-add-event');
    if (btnAdd) {
        btnAdd.addEventListener('click', () => {
            const name = prompt("Enter new station name (e.g., Dinner):");
            if (name) {
                const id = name.toLowerCase().replace(/\s+/g, '_');
                addStationButton(id, name);
                saveCustomEvent(id, name);
            }
        });
    }

    // Load saved events
    const saved = JSON.parse(localStorage.getItem('custom_events') || '[]');
    saved.forEach(e => addStationButton(e.id, e.name));
}

function addStationButton(id, name) {
    const container = document.querySelector('.station-selector');
    // Check if exists
    if (document.querySelector(`.station-btn[data-event="${id}"]`)) return;

    const btn = document.createElement('button');
    btn.className = 'station-btn';
    btn.dataset.event = id;
    btn.textContent = name;

    btn.addEventListener('click', () => {
        document.querySelectorAll('.station-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentStation = id;
        els.attendanceResult.textContent = `Station: ${name.toUpperCase()} - Ready to scan`;
    });

    container.appendChild(btn);
}

function saveCustomEvent(id, name) {
    const saved = JSON.parse(localStorage.getItem('custom_events') || '[]');
    saved.push({ id, name });
    localStorage.setItem('custom_events', JSON.stringify(saved));
}

// --- Reports Logic ---
async function setupReports() {
    els.btnExport.addEventListener('click', exportCSV);

    // Search Listener
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            const rows = document.querySelectorAll('#report-table tbody tr');
            rows.forEach(row => {
                const text = row.innerText.toLowerCase();
                row.style.display = text.includes(term) ? '' : 'none';
            });
        });
    }
}

async function loadReports() {
    const participants = await db.getAllParticipants();
    const attendance = await db.getAllAttendance();

    els.totalParticipants.textContent = participants.length;
    els.totalScans.textContent = attendance.length;

    els.reportTableBody.innerHTML = '';

    // Map attendance for easier lookup
    const attMap = {}; // qrId -> { breakfast: true, lunch: true ... }
    const stats = {}; // event -> count

    attendance.forEach(a => {
        if (!attMap[a.qrId]) attMap[a.qrId] = {};
        attMap[a.qrId][a.event] = true;

        // Stats
        stats[a.event] = (stats[a.event] || 0) + 1;
    });

    participants.forEach(p => {
        const row = document.createElement('tr');
        const att = attMap[p.qrId] || {};

        row.innerHTML = `
            <td>${p.qrId}</td>
            <td>${p.name}</td>
            <td>${att.breakfast ? '✅' : '-'}</td>
            <td>${att.lunch ? '✅' : '-'}</td>
            <td>${att.snacks ? '✅' : '-'}</td>
            <td>${att.main ? '✅' : '-'}</td>
        `;
        els.reportTableBody.appendChild(row);
    });

    updateChart(stats);
}

function updateChart(stats) {
    const canvas = document.getElementById('attendance-chart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Merge standard events with any custom ones found in stats
    const labels = ['breakfast', 'lunch', 'snacks', 'main', ...Object.keys(stats).filter(k => !['breakfast', 'lunch', 'snacks', 'main'].includes(k))];
    const data = labels.map(l => stats[l] || 0);

    if (attendanceChart) {
        attendanceChart.destroy();
    }

    attendanceChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels.map(l => l.toUpperCase()),
            datasets: [{
                label: 'Attendance Count',
                data: data,
                backgroundColor: 'rgba(103, 80, 164, 0.6)',
                borderColor: 'rgba(103, 80, 164, 1)',
                borderWidth: 1,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true, ticks: { precision: 0 }, grid: { display: false } },
                x: { grid: { display: false } }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

async function exportCSV() {
    const participants = await db.getAllParticipants();
    const attendance = await db.getAllAttendance();

    // Pivot data
    const attMap = {};
    const allEvents = new Set(['breakfast', 'lunch', 'snacks', 'main']);

    attendance.forEach(a => {
        if (!attMap[a.qrId]) attMap[a.qrId] = {};
        attMap[a.qrId][a.event] = new Date(a.timestamp).toLocaleTimeString();
        allEvents.add(a.event);
    });

    const eventsList = Array.from(allEvents);
    let csv = `QR ID,Name,Email,${eventsList.map(e => e.toUpperCase()).join(',')}\n`;

    participants.forEach(p => {
        const att = attMap[p.qrId] || {};
        const row = [p.qrId, p.name, p.email || ''];
        eventsList.forEach(e => row.push(att[e] || ''));
        csv += row.join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_report_${Date.now()}.csv`;
    a.click();
}

// Start
init();
