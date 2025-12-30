import { db } from './idb.js';

const SUPABASE_URL = 'https://hjdqqdmjyvsecdgusded.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqZHFxZG1qeXZzZWNkZ3VzZGVkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjcxMDc2ODksImV4cCI6MjA4MjY4MzY4OX0.6JDa9arlyLzAJKcSVsGmNLXNxcBH0Lyp5ivRBRf8Xqs';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

export const sync = {
    async init() {
        console.log('Sync: Initializing...');
        await this.pullAll();
        this.subscribe();
    },

    async pullAll() {
        // 1. Participants
        const { data: participants, error: pError } = await supabase.from('participants').select('*');
        if (pError) console.error('Sync: Error fetching participants', pError);
        else if (participants) {
            for (const p of participants) {
                await db.saveParticipant({
                    qrId: p.qr_id,
                    name: p.name,
                    email: p.email,
                    linked: p.linked
                });
            }
        }

        // 2. Attendance
        const { data: attendance, error: aError } = await supabase.from('attendance').select('*');
        if (aError) console.error('Sync: Error fetching attendance', aError);
        else if (attendance) {
            for (const a of attendance) {
                await db.markAttendance({
                    qrId: a.qr_id,
                    event: a.event,
                    timestamp: a.timestamp,
                    status: a.status
                });
            }
        }

        console.log('Sync: Pull complete');
        window.dispatchEvent(new CustomEvent('data-updated'));
    },

    subscribe() {
        supabase
            .channel('public:all')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'participants' }, async (payload) => {
                console.log('Sync: Participant change', payload);
                const p = payload.new;
                if (p) {
                    await db.saveParticipant({
                        qrId: p.qr_id,
                        name: p.name,
                        email: p.email,
                        linked: p.linked
                    });
                    window.dispatchEvent(new CustomEvent('data-updated'));
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, async (payload) => {
                console.log('Sync: Attendance change', payload);
                const a = payload.new;
                if (a) {
                    await db.markAttendance({
                        qrId: a.qr_id,
                        event: a.event,
                        timestamp: a.timestamp,
                        status: a.status
                    });
                    window.dispatchEvent(new CustomEvent('data-updated'));
                }
            })
            .subscribe();
        console.log('Sync: Subscribed to realtime updates');
    },

    async pushParticipant(p) {
        const { error } = await supabase.from('participants').upsert({
            qr_id: p.qrId,
            name: p.name,
            email: p.email,
            linked: p.linked
        });
        if (error) console.error('Sync: Push participant error', error);
    },

    async pushAttendance(a) {
        const { error } = await supabase.from('attendance').upsert({
            qr_id: a.qrId,
            event: a.event,
            timestamp: a.timestamp,
            status: a.status
        });
        if (error) console.error('Sync: Push attendance error', error);
    }
};
