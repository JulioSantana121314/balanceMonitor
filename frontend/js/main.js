// ============================================
// GLOBAL STATE
// ============================================

let executions = [];
let currentExecution = null;
let currentReviewRecord = null;
let currentHistoryRecordId = null;

// ============================================
// RENDER FUNCTIONS
// ============================================

function renderExecutions() {
    const grid = document.getElementById('executions-grid');
    
    if (!executions || executions.length === 0) {
        grid.innerHTML = '<p class="text-gray-500 col-span-full text-center py-8">No hay ejecuciones disponibles</p>';
        updateStats();
        return;
    }
    
    grid.innerHTML = executions.map((exec, index) => {
        const icon = exec.status === 'completed' ? '🟢' : '🟠';
        const statusClass = exec.status === 'completed' ? 'completed' : 'pending';
        const time = exec.timestamp.split(' ')[1].slice(0, 5);
        const date = exec.timestamp.split(' ')[0];
        
        return `
            <div class="execution-circle ${statusClass}" 
                 onclick="openExecutionModal(${exec.id})"
                 data-index="${index}"
                 data-status="${exec.status}"
                 data-groups="${exec.groups.join(',')}">
                ${icon}
                <div class="tooltip">
                    <strong>#${exec.id}</strong><br>
                    ${date}<br>
                    ${time}
                </div>
            </div>
        `;
    }).join('');
    
    updateStats();
    applyFilters();
}

function updateStats() {
    const total = executions.length;
    const completed = executions.filter(e => e.status === 'completed').length;
    const pending = executions.filter(e => e.status === 'pending').length;
    
    document.getElementById('stat-total').textContent = total;
    document.getElementById('stat-completed').textContent = completed;
    document.getElementById('stat-pending').textContent = pending;
    
    if (executions.length > 0) {
        const lastExec = executions[0];
        const now = new Date();
        const lastTime = new Date(lastExec.timestamp);
        const minutes = Math.floor((now - lastTime) / 60000);
        document.getElementById('stat-last').textContent = minutes < 60 ? `Hace ${minutes} min` : `Hace ${Math.floor(minutes/60)} hrs`;
    }
}

// ============================================
// API CALLS
// ============================================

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

function renderExecutionModal() {
    if (!currentExecution) return;
    
    document.getElementById('modal-title').textContent = `Ejecución #${currentExecution.id}`;
    document.getElementById('modal-timestamp').textContent = currentExecution.timestamp;
    
    const statusBadge = document.getElementById('modal-status-badge');
    if (currentExecution.status === 'completed') {
        statusBadge.className = 'status-badge completed';
        statusBadge.textContent = '🟢 Completada';
    } else {
        statusBadge.className = 'status-badge pending';
        statusBadge.textContent = '🟠 Pendiente de Revisión';
    }
    
    document.getElementById('modal-total-records').textContent = currentExecution.totalRecords;
    document.getElementById('modal-with-diff').textContent = currentExecution.withDiff;
    document.getElementById('modal-reviewed').textContent = currentExecution.reviewed;
    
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
    
    const records = currentExecution.records || [];
    const tableHtml = records.map(r => `
        <tr>
            <td>${r.grupo}</td>
            <td>${r.website}</td>
            <td>${r.username}</td>
            <td><span class="font-semibold ${r.diferenciaVariacion < 0 ? 'text-red-600' : 'text-green-600'}">${r.diferenciaVariacion}</span></td>
            <td>
                <span class="status-badge ${r.reviewStatus === 'pending' ? 'pending' : 'completed'} text-xs">
                    ${r.reviewStatus === 'pending' ? '🟠 Pendiente' : 
                      r.reviewStatus === 'reviewed' ? '🟢 Revisado' :
                      r.reviewStatus === 'resolved' ? '🔧 Resuelto' :
                      '⚪ Ignorado'}
                </span>
            </td>
            <td>
                <div class="flex gap-2">
                    <button onclick="openReviewModal('${r._id}')" class="btn-text" title="${r.reviewStatus === 'pending' ? 'Revisar' : 'Editar'}">
                        ${r.reviewStatus === 'pending' ? '✓ Revisar' : '✏️ Editar'}
                    </button>
                    <button onclick="openHistoryModal('${r._id}')" class="btn-text text-blue-600" title="Ver historial">
                        📋
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
    document.getElementById('modal-records-table').innerHTML = tableHtml || '<tr><td colspan="6" class="text-center text-gray-500">No hay registros con diferencias</td></tr>';
}

function closeExecutionModal() {
    document.getElementById('execution-modal').classList.remove('active');
    currentExecution = null;
}

// ============================================
// REVIEW MODAL
// ============================================

async function openReviewModal(recordId) {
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
    
    const statusRadios = document.querySelectorAll('input[name="review-status"]');
    statusRadios.forEach(radio => {
        radio.checked = radio.value === record.reviewStatus;
    });
    
    await loadRecordHistory(recordId);
    
    document.getElementById('review-modal').classList.add('active');
}

async function loadRecordHistory(recordId) {
    try {
        const response = await API.fetch(`/executions/${currentExecution.id}/records/${recordId}/history`);
        const { recordInfo, history } = response.data;
        
        const historySection = document.getElementById('review-history-section');
        const historyList = document.getElementById('review-history-list');
        const editCount = document.getElementById('review-edit-count');
        
        if (history && history.length > 0) {
            historySection.style.display = 'block';
            editCount.textContent = `${recordInfo.editCount || history.length} edición(es)`;
            
            historyList.innerHTML = history.reverse().map(entry => {
                const timestamp = new Date(entry.changedAt).toLocaleString('es-PE', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                });
                
                let actionIcon = '📝';
                let actionText = 'Editado';
                
                if (entry.action === 'status_changed') {
                    actionIcon = '🔄';
                    actionText = `Estado: ${entry.previousStatus} → ${entry.newStatus}`;
                } else if (entry.action === 'notes_updated') {
                    actionIcon = '💬';
                    actionText = 'Notas actualizadas';
                } else if (entry.action === 'created') {
                    actionIcon = '✨';
                    actionText = 'Creado';
                }
                
                return `
                    <div class="border-b border-gray-200 pb-2 mb-2 last:border-0">
                        <div class="flex justify-between items-start mb-1">
                            <span class="text-xs font-semibold">${actionIcon} ${actionText}</span>
                            <span class="text-xs text-gray-500">${timestamp}</span>
                        </div>
                        <p class="text-xs text-gray-600">Por: ${entry.changedBy}</p>
                        ${entry.newNotes ? `<p class="text-xs text-gray-700 mt-1 italic">"${entry.newNotes}"</p>` : ''}
                    </div>
                `;
            }).join('');
        } else {
            historySection.style.display = 'none';
        }
    } catch (error) {
        console.error('Error cargando historial:', error);
        document.getElementById('review-history-section').style.display = 'none';
    }
}

function closeReviewModal() {
    document.getElementById('review-modal').classList.remove('active');
    currentReviewRecord = null;
}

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
                reviewedBy: 'admin@company.com'
            })
        });
        
        alert(`✅ Registro marcado como ${status}`);
        
        closeReviewModal();
        await openExecutionModal(currentExecution.id);
        await loadExecutions();
    } catch (error) {
        console.error('Error guardando revisión:', error);
        alert('Error al guardar revisión');
    }
}

// ============================================
// HISTORY MODAL
// ============================================

async function openHistoryModal(recordId) {
    const record = currentExecution.records.find(r => r._id === recordId);
    if (!record) return;
    
    currentHistoryRecordId = recordId;
    
    document.getElementById('history-modal-title').textContent = `${record.website} - ${record.username}`;
    document.getElementById('history-modal-subtitle').textContent = `Grupo: ${record.grupo} | Diferencia: ${record.diferenciaVariacion}`;
    
    try {
        const response = await API.fetch(`/executions/${currentExecution.id}/records/${recordId}/history`);
        const { recordInfo, history } = response.data;
        
        const statusLabels = {
            'pending': '🟠 Pendiente',
            'reviewed': '🟢 Revisado',
            'resolved': '🔧 Resuelto',
            'ignored': '⚪ Ignorado'
        };
        
        document.getElementById('history-current-status').textContent = statusLabels[recordInfo.currentStatus] || recordInfo.currentStatus;
        document.getElementById('history-last-edited').textContent = recordInfo.lastEditedAt 
            ? new Date(recordInfo.lastEditedAt).toLocaleString('es-PE')
            : 'N/A';
        document.getElementById('history-last-editor').textContent = recordInfo.lastEditedBy || 'N/A';
        document.getElementById('history-edit-count').textContent = recordInfo.editCount || 0;
        
        const timeline = document.getElementById('history-timeline');
        
        if (history && history.length > 0) {
            timeline.innerHTML = history.reverse().map((entry, index) => {
                const timestamp = new Date(entry.changedAt).toLocaleString('es-PE', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
                
                let actionIcon = '📝';
                let actionText = 'Editado';
                let actionColor = 'bg-blue-50 border-blue-200';
                
                if (entry.action === 'created') {
                    actionIcon = '✨';
                    actionText = 'Registro creado';
                    actionColor = 'bg-green-50 border-green-200';
                } else if (entry.action === 'status_changed') {
                    actionIcon = '🔄';
                    actionText = 'Estado modificado';
                    actionColor = 'bg-yellow-50 border-yellow-200';
                } else if (entry.action === 'notes_updated') {
                    actionIcon = '💬';
                    actionText = 'Notas actualizadas';
                    actionColor = 'bg-purple-50 border-purple-200';
                }
                
                const isFirst = index === history.length - 1;
                
                return `
                    <div class="relative pl-8 pb-4 ${!isFirst ? 'border-l-2 border-gray-300' : ''}">
                        <div class="absolute left-0 top-0 w-6 h-6 rounded-full ${actionColor} border-2 flex items-center justify-center -ml-3">
                            <span class="text-xs">${actionIcon}</span>
                        </div>
                        
                        <div class="bg-white border rounded-lg p-4">
                            <div class="flex justify-between items-start mb-2">
                                <h5 class="font-semibold text-sm">${actionText}</h5>
                                <span class="text-xs text-gray-500">${timestamp}</span>
                            </div>
                            
                            <p class="text-xs text-gray-600 mb-2">Por: <strong>${entry.changedBy}</strong></p>
                            
                            ${entry.action === 'status_changed' ? `
                                <div class="bg-gray-50 rounded p-2 text-xs">
                                    <span class="text-gray-600">De:</span> <strong>${entry.previousStatus}</strong> 
                                    <span class="mx-2">→</span> 
                                    <span class="text-gray-600">A:</span> <strong>${entry.newStatus}</strong>
                                </div>
                            ` : ''}
                            
                            ${entry.action === 'notes_updated' || entry.action === 'edited' ? `
                                <div class="mt-2">
                                    ${entry.previousNotes ? `
                                        <div class="bg-red-50 rounded p-2 mb-2 text-xs">
                                            <p class="text-gray-600 font-semibold mb-1">Nota anterior:</p>
                                            <p class="text-gray-700 italic">"${entry.previousNotes}"</p>
                                        </div>
                                    ` : ''}
                                    ${entry.newNotes ? `
                                        <div class="bg-green-50 rounded p-2 text-xs">
                                            <p class="text-gray-600 font-semibold mb-1">Nueva nota:</p>
                                            <p class="text-gray-700 italic">"${entry.newNotes}"</p>
                                        </div>
                                    ` : ''}
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            timeline.innerHTML = '<p class="text-gray-500 text-center py-4">No hay historial disponible</p>';
        }
        
        document.getElementById('history-modal').classList.add('active');
    } catch (error) {
        console.error('Error cargando historial:', error);
        alert('Error al cargar historial');
    }
}

function closeHistoryModal() {
    document.getElementById('history-modal').classList.remove('active');
    currentHistoryRecordId = null;
}

function openReviewModalFromHistory() {
    closeHistoryModal();
    if (currentHistoryRecordId) {
        openReviewModal(currentHistoryRecordId);
    }
}

// ============================================
// ACTIONS
// ============================================

function runNewPipeline() {
    alert('⚠️ Para ejecutar la pipeline, corre tu script Python modificado.\n\nEl script guardará automáticamente en MongoDB.');
}

async function reviewAllPending() {
    if (!currentExecution) return;
    
    const records = currentExecution.records || [];
    const pending = records.filter(r => r.reviewStatus === 'pending');
    
    if (pending.length === 0) {
        alert('No hay registros pendientes');
        return;
    }
    
    if (confirm(`¿Marcar todos los ${pending.length} registros pendientes como revisados?`)) {
        try {
            for (const record of pending) {
                await API.fetch(`/executions/${currentExecution.id}/records/${record._id}/review`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                        status: 'reviewed',
                        note: 'Revisión masiva',
                        reviewedBy: 'admin@company.com'
                    })
                });
            }
            
            alert(`✅ ${pending.length} registros marcados como revisados`);
            closeExecutionModal();
            await loadExecutions();
        } catch (error) {
            console.error('Error en revisión masiva:', error);
            alert('Error al revisar registros');
        }
    }
}

function exportExecution() {
    if (!currentExecution) return;
    window.open(`http://localhost:3000/api/executions/${currentExecution.id}/export`, '_blank');
}

// ============================================
// FILTER FUNCTIONS
// ============================================

function applyFilters() {
    const showPending = document.getElementById('filter-pending').checked;
    const showCompleted = document.getElementById('filter-completed').checked;
    const selectedGroup = document.getElementById('filter-group').value;
    const selectedDate = document.getElementById('filter-date').value;
    
    const circles = document.querySelectorAll('.execution-circle');
    
    circles.forEach((circle, index) => {
        const execution = executions[index];
        if (!execution) return;
        
        let shouldShow = true;
        
        if (!showPending && execution.status === 'pending') {
            shouldShow = false;
        }
        if (!showCompleted && execution.status === 'completed') {
            shouldShow = false;
        }
        
        if (selectedGroup !== 'all') {
            if (!execution.groups || !execution.groups.includes(selectedGroup)) {
                shouldShow = false;
            }
        }
        
        if (selectedDate) {
            const executionDate = execution.timestamp.split(' ')[0];
            if (executionDate !== selectedDate) {
                shouldShow = false;
            }
        }
        
        circle.style.display = shouldShow ? 'flex' : 'none';
    });
    
    updateFilteredStats();
}

function updateFilteredStats() {
    const circles = document.querySelectorAll('.execution-circle');
    let visibleTotal = 0;
    let visibleCompleted = 0;
    let visiblePending = 0;
    
    circles.forEach((circle, index) => {
        if (circle.style.display !== 'none') {
            visibleTotal++;
            const execution = executions[index];
            if (execution) {
                if (execution.status === 'completed') visibleCompleted++;
                if (execution.status === 'pending') visiblePending++;
            }
        }
    });
    
    document.getElementById('stat-total').textContent = visibleTotal;
    document.getElementById('stat-completed').textContent = visibleCompleted;
    document.getElementById('stat-pending').textContent = visiblePending;
    
    const indicator = document.getElementById('filter-indicator');
    if (indicator) {
        const totalExecs = executions.length;
        if (visibleTotal < totalExecs) {
            indicator.style.display = 'block';
            document.getElementById('filtered-count').textContent = visibleTotal;
            document.getElementById('total-count').textContent = totalExecs;
        } else {
            indicator.style.display = 'none';
        }
    }
}

function resetFilters() {
    document.getElementById('filter-pending').checked = true;
    document.getElementById('filter-completed').checked = true;
    document.getElementById('filter-group').value = 'all';
    document.getElementById('filter-date').value = '';
    applyFilters();
}

// ============================================
// INITIALIZE
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    loadExecutions();
    
    document.getElementById('filter-pending').addEventListener('change', applyFilters);
    document.getElementById('filter-completed').addEventListener('change', applyFilters);
    document.getElementById('filter-group').addEventListener('change', applyFilters);
    document.getElementById('filter-date').addEventListener('change', applyFilters);
    document.getElementById('btn-reset-filters').addEventListener('click', resetFilters);
});
