// ============================================
// API CALLS (reemplaza mock data)
// ============================================

let executions = [];
let currentExecution = null;
let currentReviewRecord = null;

// Cargar ejecuciones desde el backend
async function loadExecutions() {
    try {
        const response = await API.fetch('/executions?limit=100');
        executions = response.data.map(exec => ({
            id: exec.executionId,
            timestamp: new Date(exec.timestamp).toISOString().replace('T', ' ').slice(0, 19),
            status: exec.status,
            totalRecords: exec.totalRecords,
            withDiff: exec.recordsWithDiff,
            reviewed: exec.recordsReviewed,
            groups: exec.groups
        }));
        renderExecutions();
    } catch (error) {
        console.error('Error cargando ejecuciones:', error);
        alert('Error al cargar datos. Verifica que el backend esté corriendo.');
    }
}

// Cargar detalle de ejecución
async function openExecutionModal(executionId) {
    try {
        const response = await API.fetch(`/executions/${executionId}`);
        const { execution, records } = response.data;
        
        currentExecution = {
            id: execution.executionId,
            timestamp: new Date(execution.timestamp).toISOString().replace('T', ' ').slice(0, 19),
            status: execution.status,
            totalRecords: execution.totalRecords,
            withDiff: execution.recordsWithDiff,
            reviewed: execution.recordsReviewed,
            groups: execution.groups,
            groupsBreakdown: execution.groupsBreakdown || [],
            records: records
        };
        
        renderExecutionModal();
        document.getElementById('execution-modal').classList.add('active');
    } catch (error) {
        console.error('Error cargando detalle:', error);
        alert('Error al cargar detalle de ejecución');
    }
}

// Renderizar modal con datos reales
function renderExecutionModal() {
    if (!currentExecution) return;
    
    document.getElementById('modal-title').textContent = `Ejecución #${currentExecution.id}`;
    document.getElementById('modal-timestamp').textContent = currentExecution.timestamp;
    
    // Status badge
    const statusBadge = document.getElementById('modal-status-badge');
    if (currentExecution.status === 'completed') {
        statusBadge.className = 'status-badge completed';
        statusBadge.textContent = '🟢 Completada';
    } else {
        statusBadge.className = 'status-badge pending';
        statusBadge.textContent = '🟠 Pendiente de Revisión';
    }
    
    // Stats
    document.getElementById('modal-total-records').textContent = currentExecution.totalRecords;
    document.getElementById('modal-with-diff').textContent = currentExecution.withDiff;
    document.getElementById('modal-reviewed').textContent = currentExecution.reviewed;
    
    // Groups breakdown
    const groupsHtml = (currentExecution.groupsBreakdown || []).map(g => `
        <div class="group-row">
            <span class="name">${g.grupo}</span>
            <div class="stats">
                <span>Registros: <strong>${g.totalRecords}</strong></span>
                <span class="diff ${g.totalDiff < 0 ? 'negative' : 'positive'}">
                    Diff: ${g.totalDiff > 0 ? '+' : ''}${g.totalDiff}
                </span>
            </div>
        </div>
    `).join('');
    document.getElementById('modal-groups-breakdown').innerHTML = groupsHtml || '<p class="text-gray-500">No hay datos de grupos</p>';
    
    // Records table
    const records = currentExecution.records || [];
    const tableHtml = records.map(r => `
        <tr>
            <td>${r.grupo}</td>
            <td>${r.website}</td>
            <td>${r.username}</td>
            <td><span class="font-semibold ${r.diferenciaVariacion < 0 ? 'text-red-600' : 'text-green-600'}">${r.diferenciaVariacion}</span></td>
            <td>
                <span class="status-badge ${r.reviewStatus === 'pending' ? 'pending' : 'completed'} text-xs">
                    ${r.reviewStatus === 'pending' ? '🟠 Pendiente' : '🟢 Revisado'}
                </span>
            </td>
            <td>
                ${r.reviewStatus === 'pending' ? `<button onclick="openReviewModal('${r._id}')" class="btn-text">✓ Revisar</button>` : ''}
            </td>
        </tr>
    `).join('');
    document.getElementById('modal-records-table').innerHTML = tableHtml || '<tr><td colspan="6" class="text-center text-gray-500">No hay registros con diferencias</td></tr>';
}

// Abrir modal de revisión
function openReviewModal(recordId) {
    const record = currentExecution.records.find(r => r._id === recordId);
    if (!record) return;
    
    currentReviewRecord = record;
    
    document.getElementById('review-modal-title').textContent = `Revisar: ${record.website} - ${record.username}`;
    document.getElementById('review-grupo').textContent = record.grupo;
    document.getElementById('review-website').textContent = record.website;
    document.getElementById('review-username').textContent = record.username;
    document.getElementById('review-diff').textContent = record.diferenciaVariacion;
    document.getElementById('review-bal-ant').textContent = `$${(record.balanceAnterior || 0).toLocaleString()}`;
    document.getElementById('review-bal-act').textContent = `$${(record.balanceActual || 0).toLocaleString()}`;
    document.getElementById('review-fecha-ant').textContent = record.fechaAnterior;
    document.getElementById('review-fecha-act').textContent = record.fechaActual;
    document.getElementById('review-add').textContent = `$${(record.totalSumAdd || 0).toLocaleString()}`;
    document.getElementById('review-out').textContent = `$${(record.totalSumWithdraw || 0).toLocaleString()}`;
    document.getElementById('review-notes').value = record.reviewNotes || '';
    
    document.getElementById('review-modal').classList.add('active');
}

// Guardar revisión
async function saveReview() {
    if (!currentReviewRecord) return;
    
    const status = document.querySelector('input[name="review-status"]:checked').value;
    const note = document.getElementById('review-notes').value;
    
    try {
        await API.fetch(`/executions/${currentExecution.id}/records/${currentReviewRecord._id}/review`, {
            method: 'PATCH',
            body: JSON.stringify({
                status,
                note,
                reviewedBy: 'admin@company.com' // TODO: Obtener de sesión de usuario
            })
        });
        
        alert(`✅ Registro marcado como ${status}`);
        
        closeReviewModal();
        await openExecutionModal(currentExecution.id); // Recargar modal
        await loadExecutions(); // Actualizar grid
    } catch (error) {
        console.error('Error guardando revisión:', error);
        alert('Error al guardar revisión');
    }
}

// Ejecutar nueva pipeline (simulado - en realidad llamarías tu script Python)
async function runNewPipeline() {
    alert('⚠️ Para ejecutar la pipeline, corre tu script Python modificado.\n\nEl script guardará automáticamente en MongoDB.');
    // En el futuro podrías agregar:
    // await API.fetch('/executions/run', { method: 'POST' });
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadExecutions();
});
