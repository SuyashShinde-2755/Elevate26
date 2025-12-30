const DB_NAME = 'elevate26_db';
const DB_VERSION = 1;

export const db = {
    async open() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('participants')) {
                    db.createObjectStore('participants', { keyPath: 'qrId' });
                }
                if (!db.objectStoreNames.contains('attendance')) {
                    db.createObjectStore('attendance', { keyPath: ['qrId', 'event'] });
                }
            };

            request.onsuccess = (e) => resolve(e.target.result);
            request.onerror = (e) => reject(e.target.error);
        });
    },

    async getParticipant(qrId) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('participants', 'readonly');
            const store = tx.objectStore('participants');
            const request = store.get(qrId);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    async saveParticipant(participant) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('participants', 'readwrite');
            const store = tx.objectStore('participants');
            const request = store.put(participant);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    async getAttendance(qrId, event) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('attendance', 'readonly');
            const store = tx.objectStore('attendance');
            const request = store.get([qrId, event]);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    async markAttendance(record) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('attendance', 'readwrite');
            const store = tx.objectStore('attendance');
            const request = store.put(record);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    async getAllParticipants() {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('participants', 'readonly');
            const store = tx.objectStore('participants');
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    async getAllAttendance() {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('attendance', 'readonly');
            const store = tx.objectStore('attendance');
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
};
