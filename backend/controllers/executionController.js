const Execution = require('../models/Execution');
const Record = require('../models/Record');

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

// POST /api/executions - Crear nueva ejecución
exports.createExecution = async (req, res) => {
    try {
        const { groups, records, metadata } = req.body;
        
        // Calcular estadísticas
        const recordsWithDiff = records.filter(r => r.diferencia_variacion !== 0).length;
        const groupsBreakdown = calculateGroupsBreakdown(records);
        
        // Crear ejecución
        const execution = new Execution({
            totalRecords: records.length,
            recordsWithDiff,
            recordsReviewed: 0,
            groups: [...new Set(records.map(r => r.grupo))],
            groupsBreakdown,
            metadata
        });
        
        execution.updateStatus();
        await execution.save();
        
        // Guardar registros con diferencias
        const recordsToSave = records
            .filter(r => r.diferencia_variacion !== 0)
            .map(r => ({
                executionId: execution.executionId,
                grupo: r.grupo,
                website: r.website,
                username: r.username,
                fechaAnterior: r.fecha_anterior,
                fechaActual: r.fecha_actual,
                balanceAnterior: r.balance_anterior,
                balanceActual: r.balance_actual,
                totalSumAdd: r.total_sum_add,
                totalSumWithdraw: r.total_sum_withdraw,
                variacionEsperada: r.variacion_esperada,
                variacionReal: r.variacion_real,
                diferenciaVariacion: r.diferencia_variacion,
                reviewStatus: 'pending'
            }));
        
        if (recordsToSave.length > 0) {
            await Record.insertMany(recordsToSave);
        }
        
        res.status(201).json({
            success: true,
            message: 'Ejecución creada exitosamente',
            data: execution
        });
    } catch (error) {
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
        
        // Actualizar registro
        record.reviewStatus = status;
        record.reviewedBy = reviewedBy;
        record.reviewedAt = new Date();
        record.reviewNotes = note;
        record.reviewHistory.push({
            status,
            by: reviewedBy,
            at: new Date(),
            note
        });
        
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
        
        res.json({
            success: true,
            message: 'Registro actualizado',
            data: { record, execution }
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
