const Execution = require('../models/Execution');
const Record = require('../models/Record');

// Helper para extraer información del usuario y request
function extractUserInfo(req) {
    // Obtener IP real (considerando proxies)
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() 
        || req.headers['x-real-ip'] 
        || req.connection.remoteAddress 
        || req.socket.remoteAddress;
    
    return {
        user: req.body.reviewedBy || 'unknown',
        ip: ip,
        userAgent: req.headers['user-agent'] || 'unknown'
    };
}

// GET /api/executions - Listar todas las ejecuciones
exports.getAllExecutions = async (req, res) => {
    try {
        const { status, grupo, limit = 100 } = req.query;
        
        let query = {};
        if (status) query.status = status;
        if (grupo) query.groups = grupo;
        
        const executions = await Execution.find(query)
            .sort({ executionId: -1 })
            .limit(parseInt(limit));
        
        res.json({
            success: true,
            count: executions.length,
            data: executions
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET /api/executions/:id - Detalle de una ejecución
exports.getExecutionDetail = async (req, res) => {
    try {
        const { id } = req.params;
        
        const execution = await Execution.findOne({ executionId: parseInt(id) });
        
        if (!execution) {
            return res.status(404).json({
                success: false,
                message: 'Ejecución no encontrada'
            });
        }
        
        // Obtener registros con diferencias
        const records = await Record.find({ 
            executionId: parseInt(id),
            diferenciaVariacion: { $ne: 0 }
        });
        
        res.json({
            success: true,
            data: {
                execution,
                records
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// POST /api/executions
exports.createExecution = async (req, res) => {
    try {
        const { records, metadata } = req.body;
        
        // Validación básica
        if (!records || !Array.isArray(records)) {
            return res.status(400).json({
                success: false,
                message: 'Se requiere un array de records'
            });
        }
        
        // Obtener el último executionId
        const lastExecution = await Execution.findOne().sort({ executionId: -1 });
        const newExecutionId = lastExecution ? lastExecution.executionId + 1 : 1;
        
        // Calcular estadísticas
        const totalRecords = records.length;
        const recordsWithDiff = records.filter(r => 
            r.diferenciaVariacion && r.diferenciaVariacion !== 0
        ).length;
        
        // Obtener grupos únicos (con validación)
        const groups = [...new Set(
            records
                .map(r => r.grupo)
                .filter(g => g && typeof g === 'string' && g.trim() !== '')
        )];
        
        // Si no hay grupos, usar "Sin Grupo"
        if (groups.length === 0) {
            groups.push('Sin Grupo');
        }
        
        // Calcular breakdown por grupo
        const groupsBreakdown = groups.map(grupo => {
            const recordsDelGrupo = records.filter(r => r.grupo === grupo);
            const withDiff = recordsDelGrupo.filter(r => 
                r.diferenciaVariacion && r.diferenciaVariacion !== 0
            ).length;
            
            // Calcular totalDiff de forma segura
            const totalDiff = recordsDelGrupo.reduce((sum, r) => {
                const diff = parseFloat(r.diferenciaVariacion);
                if (!isNaN(diff) && isFinite(diff)) {
                    return sum + diff;
                }
                return sum;
            }, 0);
            
            return {
                grupo,
                totalRecords: recordsDelGrupo.length,
                withDiff,
                totalDiff: Number(totalDiff.toFixed(2)) || 0
            };
        });
        
        // Crear el documento de ejecución
        const execution = new Execution({
            executionId: newExecutionId,
            timestamp: new Date(),
            status: recordsWithDiff > 0 ? 'pending' : 'completed',
            totalRecords,
            recordsWithDiff,
            recordsReviewed: 0,
            groups,
            groupsBreakdown,
            metadata: metadata || {}
        });
        
        await execution.save();
        
        // Guardar solo los records con diferencias
        const recordsToSave = records
            .filter(r => r.diferenciaVariacion && r.diferenciaVariacion !== 0)
            .map(r => ({
                executionId: newExecutionId,
                grupo: r.grupo || 'Sin Grupo',
                website: r.website,
                username: r.username,
                fechaAnterior: r.fechaAnterior,
                fechaActual: r.fechaActual,
                balanceAnterior: parseFloat(r.balanceAnterior) || 0,
                balanceActual: parseFloat(r.balanceActual) || 0,
                totalSumAdd: parseFloat(r.totalSumAdd) || 0,
                totalSumWithdraw: parseFloat(r.totalSumWithdraw) || 0,
                variacionEsperada: parseFloat(r.variacionEsperada) || 0,
                variacionReal: parseFloat(r.variacionReal) || 0,
                diferenciaVariacion: parseFloat(r.diferenciaVariacion) || 0,
                reviewStatus: 'pending',
                reviewHistory: [{
                    action: 'created',
                    previousStatus: null,
                    newStatus: 'pending',
                    changedBy: 'system',
                    changedAt: new Date(),
                    ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
                    userAgent: req.headers['user-agent'] || 'python-pipeline'
                }]
            }));
        
        if (recordsToSave.length > 0) {
            await Record.insertMany(recordsToSave);
        }
        
        res.status(201).json({
            success: true,
            message: `Ejecución #${newExecutionId} creada exitosamente`,
            data: {
                executionId: newExecutionId,
                totalRecords,
                recordsWithDiff,
                groups,
                groupsBreakdown
            }
        });
        
    } catch (error) {
        console.error('Error creando ejecución:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// PATCH /api/executions/:id/records/:recordId/review
exports.reviewRecord = async (req, res) => {
    try {
        const { id, recordId } = req.params;
        const { status, note, reviewedBy } = req.body;
        
        const record = await Record.findById(recordId);
        
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Registro no encontrado'
            });
        }
        
        // Extraer información del usuario y request
        const userInfo = extractUserInfo(req);
        
        // Determinar tipo de acción
        const statusChanged = record.reviewStatus !== status;
        const notesChanged = (record.reviewNotes || '') !== (note || '');
        
        let action = 'edited';
        if (statusChanged && notesChanged) {
            action = 'edited';
        } else if (statusChanged) {
            action = 'status_changed';
        } else if (notesChanged) {
            action = 'notes_updated';
        }
        
        // Agregar entrada al historial
        record.addHistoryEntry(action, { status, note }, userInfo);
        
        // Actualizar campos principales
        record.reviewStatus = status;
        record.reviewedBy = reviewedBy;
        record.reviewedAt = new Date();
        record.reviewNotes = note;
        
        await record.save();
        
        // Actualizar contador de la ejecución
        const execution = await Execution.findOne({ executionId: parseInt(id) });
        const reviewedCount = await Record.countDocuments({
            executionId: parseInt(id),
            reviewStatus: { $in: ['reviewed', 'resolved', 'ignored'] }
        });
        
        execution.recordsReviewed = reviewedCount;
        execution.updateStatus();
        await execution.save();
        
        // Devolver historial público (sin IPs)
        const publicHistory = record.getPublicHistory();
        
        res.json({
            success: true,
            message: 'Registro actualizado',
            data: { 
                record: {
                    ...record.toObject(),
                    reviewHistory: publicHistory  // Historial sin IPs
                },
                execution 
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET /api/executions/:id/export
exports.exportExecution = async (req, res) => {
    try {
        const { id } = req.params;
        
        const records = await Record.find({ executionId: parseInt(id) });
        
        if (records.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No hay registros para exportar'
            });
        }
        
        // Crear CSV
        const headers = [
            'Grupo', 'Website', 'Username', 'Fecha Anterior', 'Fecha Actual',
            'Balance Anterior', 'Balance Actual', 'ADD', 'OUT',
            'Var. Esperada', 'Var. Real', 'Diferencia', 'Status', 'Notas'
        ];
        
        const rows = records.map(r => [
            r.grupo,
            r.website,
            r.username,
            r.fechaAnterior,
            r.fechaActual,
            r.balanceAnterior,
            r.balanceActual,
            r.totalSumAdd,
            r.totalSumWithdraw,
            r.variacionEsperada,
            r.variacionReal,
            r.diferenciaVariacion,
            r.reviewStatus,
            r.reviewNotes || ''
        ]);
        
        const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=execution_${id}.csv`);
        res.send(csv);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET /api/executions/:id/records/:recordId/history
exports.getRecordHistory = async (req, res) => {
    try {
        const { recordId } = req.params;
        
        const record = await Record.findById(recordId);
        
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Registro no encontrado'
            });
        }
        
        // Devolver historial público
        const publicHistory = record.getPublicHistory();
        
        res.json({
            success: true,
            data: {
                recordInfo: {
                    grupo: record.grupo,
                    website: record.website,
                    username: record.username,
                    currentStatus: record.reviewStatus,
                    currentNotes: record.reviewNotes,
                    editCount: record.editCount,
                    lastEditedAt: record.lastEditedAt,
                    lastEditedBy: record.lastEditedBy
                },
                history: publicHistory
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Helper function
function calculateGroupsBreakdown(records) {
    const breakdown = {};
    
    records.forEach(r => {
        if (!breakdown[r.grupo]) {
            breakdown[r.grupo] = {
                grupo: r.grupo,
                totalRecords: 0,
                withDiff: 0,
                totalDiff: 0
            };
        }
        
        breakdown[r.grupo].totalRecords++;
        if (r.diferencia_variacion !== 0) {
            breakdown[r.grupo].withDiff++;
            breakdown[r.grupo].totalDiff += r.diferencia_variacion;
        }
    });
    
    return Object.values(breakdown);
}

