require('dotenv').config();
const mongoose = require('mongoose');
const Execution = require('./models/Execution');
const Record = require('./models/Record');

const MONGODB_URI = process.env.MONGODB_URI;

// Datos de prueba
const mockRecords = [
    { grupo: 'Wise Gang', website: 'Fire Kirin', username: 'autostore1', diff: -15, balAnt: 4026, balAct: 4011 },
    { grupo: 'Wise Gang', website: 'Ultra Panda', username: 'autostore2', diff: -8, balAnt: 2500, balAct: 2492 },
    { grupo: 'Tierlock', website: 'Vblink', username: 'dist1', diff: 8, balAnt: 3100, balAct: 3108 },
    { grupo: 'Token Tiger', website: 'Orion Stars', username: 'auto3', diff: -42, balAnt: 5200, balAct: 5158 },
    { grupo: 'Token Tiger', website: 'Game Room', username: 'dist2', diff: -5, balAnt: 1800, balAct: 1795 },
];

async function seed() {
    try {
        console.log('🌱 Conectando a MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.log('✅ Conectado\n');

        // Limpiar datos existentes
        console.log('🗑️  Limpiando datos anteriores...');
        await Execution.deleteMany({});
        await Record.deleteMany({});
        console.log('✅ Limpieza completa\n');

        // Crear 5 ejecuciones de prueba
        console.log('📝 Creando ejecuciones de prueba...\n');
        
        for (let i = 1; i <= 5; i++) {
            const daysAgo = 5 - i;
            const timestamp = new Date();
            timestamp.setDate(timestamp.getDate() - daysAgo);
            timestamp.setHours(12 + i, 30, 0);

            // Seleccionar registros aleatorios
            const selectedRecords = mockRecords.slice(0, Math.floor(Math.random() * 3) + 2);
            const recordsWithDiff = selectedRecords.length;
            const isCompleted = Math.random() > 0.4; // 60% completadas

            // Crear ejecución
            const execution = new Execution({
                executionId: i,
                timestamp: timestamp,
                status: isCompleted ? 'completed' : 'pending',
                totalRecords: 45 + i,
                recordsWithDiff: recordsWithDiff,
                recordsReviewed: isCompleted ? recordsWithDiff : Math.floor(recordsWithDiff / 2),
                groups: [...new Set(selectedRecords.map(r => r.grupo))],
                groupsBreakdown: calculateGroupsBreakdown(selectedRecords),
                metadata: {
                    triggeredBy: 'seed-script',
                    duration: Math.floor(Math.random() * 120) + 30
                }
            });

            await execution.save();
            console.log(`✅ Ejecución #${i} creada (${execution.status})`);

            // Crear registros asociados
            for (const rec of selectedRecords) {
                const record = new Record({
                    executionId: i,
                    grupo: rec.grupo,
                    website: rec.website,
                    username: rec.username,
                    fechaAnterior: new Date(timestamp.getTime() - 3600000).toISOString().slice(0, 19).replace('T', ' '),
                    fechaActual: timestamp.toISOString().slice(0, 19).replace('T', ' '),
                    balanceAnterior: rec.balAnt,
                    balanceActual: rec.balAct,
                    totalSumAdd: Math.floor(Math.random() * 200),
                    totalSumWithdraw: Math.floor(Math.random() * 200),
                    variacionEsperada: 0,
                    variacionReal: rec.diff,
                    diferenciaVariacion: rec.diff,
                    reviewStatus: isCompleted || Math.random() > 0.5 ? 'reviewed' : 'pending',
                    reviewedBy: isCompleted ? 'admin@company.com' : null,
                    reviewedAt: isCompleted ? timestamp : null,
                    reviewNotes: isCompleted ? 'Verificado - Sin problemas' : '',
                    reviewHistory: [{
                        action: 'created',
                        previousStatus: null,
                        newStatus: 'pending',
                        previousNotes: '',
                        newNotes: '',
                        changedBy: 'system',
                        changedAt: timestamp,
                        ipAddress: '127.0.0.1',
                        userAgent: 'seed-script'
                    }]
                });
                
                await record.save();
            }
            console.log(`   → ${selectedRecords.length} registros creados\n`);
        }

        console.log('✅ Seed completado exitosamente!');
        console.log('\n📊 Abre el frontend para ver los datos\n');
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}

function calculateGroupsBreakdown(records) {
    const breakdown = {};
    records.forEach(r => {
        if (!breakdown[r.grupo]) {
            breakdown[r.grupo] = { grupo: r.grupo, totalRecords: 0, withDiff: 0, totalDiff: 0 };
        }
        breakdown[r.grupo].totalRecords++;
        breakdown[r.grupo].withDiff++;
        breakdown[r.grupo].totalDiff += r.diff;
    });
    return Object.values(breakdown);
}

seed();
