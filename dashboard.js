const STORAGE_KEY = 'controleAdesoesData';
let records = [];

// --- Utilitários ---

// Formata um número para o formato de moeda Real (R$)
const formatCurrency = (value) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

// Retorna a cor de fundo com base no status de pagamento
const getStatusColor = (status) => {
    switch (status) {
        case 'Pago Total':
            return 'bg-green-100 text-green-800';
        case 'Parcelado':
            return 'bg-blue-100 text-blue-800';
        case 'Cotação em Andamento':
            return 'bg-yellow-100 text-yellow-800';
        default:
            return 'bg-gray-100 text-gray-800';
    }
};

// Calcula a próxima quarta-feira a partir de uma data
const getNextWednesday = (date) => {
    const d = new Date(date);
    const dayOfWeek = d.getDay(); // 0 = Domingo, 3 = Quarta-feira
    const wednesday = 3;
    
    // Calcula quantos dias faltam para a próxima quarta-feira
    // Se hoje for quarta-feira (3), daysUntilWednesday será 0.
    // Se hoje for terça-feira (2), daysUntilWednesday será 1.
    let daysUntilWednesday = (wednesday - dayOfWeek + 7) % 7;
    
    // Se daysUntilWednesday for 0, significa que é quarta-feira.
    // Se o lançamento for feito na quarta-feira, a primeira parcela deve ser na próxima semana.
    if (daysUntilWednesday === 0) {
        daysUntilWednesday = 7;
    }
    
    // Adiciona os dias para chegar na próxima quarta-feira
    d.setDate(d.getDate() + daysUntilWednesday);
    
    // Zera as horas, minutos, segundos e milissegundos para evitar problemas de fuso horário
    d.setHours(0, 0, 0, 0);
    
    return d;
};

// Calcula as datas das parcelas
const calculateInstallmentDates = (startDate, numInstallments) => {
    const dates = [];
    
    // 1. Encontra a data da primeira parcela (próxima quarta-feira)
    let currentDate = getNextWednesday(startDate);
    
    for (let i = 0; i < numInstallments; i++) {
        // Para a primeira parcela, já temos a data correta.
        // Para as subsequentes, adicionamos 7 dias.
        if (i > 0) {
            currentDate.setDate(currentDate.getDate() + 7);
        }
        
        // Clona a data para evitar que a próxima iteração a modifique
        dates.push(new Date(currentDate).toISOString().split('T')[0]);
    }
    return dates;
};

// --- Persistência e CRUD ---

// Carrega dados do LocalStorage
const loadData = () => {
    const storedData = localStorage.getItem(STORAGE_KEY);
    if (storedData) {
        records = JSON.parse(storedData);
    }
    renderAll();
};

// Salva dados no LocalStorage
const saveData = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
};

// Limpa todos os dados
const clearData = () => {
    if (confirm('Tem certeza que deseja limpar TODOS os dados? Esta ação é irreversível.')) {
        records = [];
        saveData();
        renderAll();
    }
}

// Remove um registro pelo ID (UUID)
const deleteRecord = (id) => {
    if (confirm('Tem certeza que deseja remover esta adesão?')) {
        records = records.filter(record => record.id !== id);
        saveData();
        renderAll();
    }
};

// Altera o status de pagamento de uma parcela
const togglePaymentStatus = (recordId, installmentIndex) => {
    const record = records.find(r => r.id === recordId);
    if (record && record.installments && record.installments[installmentIndex]) {
        const installment = record.installments[installmentIndex];
        
        // Se a parcela estiver paga, ela volta a estar em aberto
        if (installment.paid) {
            installment.paid = false;
            installment.status = 'Em Aberto';
        } else {
            // Se a parcela estiver em aberto, ela é marcada como paga
            installment.paid = true;
            installment.status = 'Pago';
        }
        
        // Atualiza o status geral do registro
        const allPaid = record.installments.every(i => i.paid);
        const anyPaid = record.installments.some(i => i.paid);
        
        if (allPaid) {
            record.status_pagamento = 'Pago Total';
        } else if (anyPaid) {
            record.status_pagamento = 'Parcelado';
        } else if (record.num_parcelas > 0) {
            record.status_pagamento = 'Parcelado'; // Ainda em andamento, mas nenhuma paga
        } else {
            // Se não tem parcelas, o status é o original (Pago Total ou Cotação)
            // Mantemos o status original se for cotação
        }

        saveData();
        renderAll();
    }
};

// Altera o status principal de um registro (para Cotação em Andamento)
const changeRecordStatus = (id, newStatus) => {
    const record = records.find(r => r.id === id);
    if (record) {
        record.status_pagamento = newStatus;
        
        // Se mudar para Pago Total, limpa as parcelas
        if (newStatus === 'Pago Total') {
            record.num_parcelas = 0;
            record.installments = [];
        }
        
        // Se mudar para Cotação, limpa as parcelas
        if (newStatus === 'Cotação em Andamento') {
            record.num_parcelas = 0;
            record.installments = [];
        }

        saveData();
        renderAll();
    }
};


// --- Renderização e Dashboard ---

// Renderiza a tabela de dados
const renderTable = (filteredRecords = records) => {
    const tableBody = document.getElementById('data-table-body');
    tableBody.innerHTML = '';

    if (filteredRecords.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-gray-500">Nenhuma adesão registrada ou encontrada para o mês selecionado.</td></tr>';
        return;
    }

    filteredRecords.forEach(record => {
        const total = parseFloat(record.valor_total);
        const solidy = total / 2;
        const vitor = total / 2;

        const row = tableBody.insertRow();
        row.className = 'hover:bg-gray-50';
        
        // 1. Cliente e Telefone
        row.insertCell().innerHTML = `<span class="font-semibold">${record.nome}</span><br><span class="text-xs text-gray-500">${record.telefone}</span>`;
        
        // 2. Placa e Tipo
        row.insertCell().innerHTML = `<span class="font-medium">${record.placa}</span><br><span class="text-xs ${record.tipo_veiculo === 'Caminhão' ? 'text-orange-500' : 'text-primary'}">${record.tipo_veiculo}</span>`;
        
        // 3. Valor Total
        row.insertCell().textContent = formatCurrency(total);
        
        // 4. Repasse Solidy
        row.insertCell().textContent = formatCurrency(solidy);
        row.cells[3].className = 'font-medium text-solidy';
        
        // 5. Repasse Vitor
        row.insertCell().textContent = formatCurrency(vitor);
        row.cells[4].className = 'font-medium text-vitor';
        
        // 6. Status Pagamento
        row.insertCell().innerHTML = `<span class="px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(record.status_pagamento)}">${record.status_pagamento}</span>`;
        
        // 7. Parcelas (Detalhe)
        let installmentsHTML = '';
        if (record.installments && record.installments.length > 0) {
            installmentsHTML = record.installments.map((inst, index) => {
                const date = new Date(inst.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                const statusClass = inst.paid ? 'bg-green-500 hover:bg-green-600' : 'bg-red-500 hover:bg-red-600';
                const statusText = inst.paid ? 'Paga' : 'Em Aberto';
                
                return `
                    <div class="flex items-center justify-between text-xs py-1 border-b last:border-b-0">
                        <span>${date} (${formatCurrency(inst.value)})</span>
                        <button onclick="togglePaymentStatus('${record.id}', ${index})" class="${statusClass} text-white px-2 py-0.5 rounded transition duration-150" title="Mudar Status">${statusText}</button>
                    </div>
                `;
            }).join('');
        } else {
            installmentsHTML = `<span class="text-xs text-gray-500">Pagamento Único ou Cotação</span>`;
        }
        row.insertCell().innerHTML = `<div class="flex flex-col">${installmentsHTML}</div>`;
        
        // 8. Ações (Excluir e Mudar Status)
        const actionsCell = row.insertCell();
        actionsCell.className = 'flex space-x-2';
        
        // Botão de Excluir
        const deleteButton = `<button onclick="deleteRecord('${record.id}')" class="text-red-500 hover:text-red-700 p-1 rounded transition duration-150" title="Excluir"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 10-2 0v6a1 1 0 102 0V8z" clip-rule="evenodd" /></svg></button>`;
        
        // Dropdown de Mudar Status
        const statusDropdown = `
            <div class="relative inline-block text-left">
                <select onchange="changeRecordStatus('${record.id}', this.value)" class="text-xs bg-gray-100 hover:bg-gray-200 p-1 rounded border border-gray-300 transition duration-150">
                    <option value="" disabled selected>Mudar Status</option>
                    <option value="Pago Total">Pago Total</option>
                    <option value="Cotação em Andamento">Cotação em Andamento</option>
                </select>
            </div>
        `;
        
        actionsCell.innerHTML = deleteButton + statusDropdown;
    });
};

// Atualiza todos os KPIs do Dashboard
const updateDashboard = (filteredRecords = records) => {
    let faturamentoTotalRecebido = 0;
    let totalAReceber = 0;
    let veiculosFechados = 0;
    let cotacoesEmAndamento = 0;
    let totalExpectativaCotacao = 0; // Novo acumulador
    let contagemCarros = 0;
    let contagemMotos = 0;
    let contagemCaminhoes = 0;

    filteredRecords.forEach(record => {
        const valorTotal = parseFloat(record.valor_total);

        // Lógica para Faturamento Total Recebido (KPI 1)
        if (record.status_pagamento === 'Pago Total') {
            faturamentoTotalRecebido += valorTotal;
            veiculosFechados += 1;
        } else if (record.status_pagamento === 'Parcelado' && record.installments) {
            // Soma o valor das parcelas PAGAS
            record.installments.forEach(inst => {
                if (inst.paid) {
                    faturamentoTotalRecebido += inst.value;
                }
            });
            
            // Conta como veículo fechado se tiver pelo menos uma parcela paga
            if (record.installments.some(i => i.paid)) {
                veiculosFechados += 1;
            }
        }

        // Lógica para Valor Total Futuro a Receber (KPI 6) - APENAS PARCELAS EM ABERTO
        if (record.status_pagamento === 'Parcelado' && record.installments) {
            // Soma o valor das parcelas EM ABERTO
            record.installments.forEach(inst => {
                if (!inst.paid) {
                    totalAReceber += inst.value;
                }
            });
        }
        
        // Lógica para Cotações Veículos (KPI 5)
        if (record.status_pagamento === 'Cotação em Andamento') {
            cotacoesEmAndamento += 1;
            // Acumula a expectativa de recebimento
            totalExpectativaCotacao += valorTotal; // Usando valor_total como expectativa
        }

        // Contagem de Veículos Fechados por Tipo (KPIs 4, 7, 8, 9)
        if (record.status_pagamento === 'Pago Total' || (record.status_pagamento === 'Parcelado' && record.installments && record.installments.some(i => i.paid))) {
            if (record.tipo_veiculo === 'Carro') contagemCarros++;
            if (record.tipo_veiculo === 'Moto') contagemMotos++;
            if (record.tipo_veiculo === 'Caminhão') contagemCaminhoes++;
        }
    });

    // Atualização dos elementos do DOM
    document.getElementById('kpi-total-recebido').textContent = formatCurrency(faturamentoTotalRecebido);
    document.getElementById('kpi-solidy-recebido').textContent = formatCurrency(faturamentoTotalRecebido / 2);
    document.getElementById('kpi-vitor-recebido').textContent = formatCurrency(faturamentoTotalRecebido / 2);
    document.getElementById('kpi-veiculos-fechados').textContent = veiculosFechados.toString();
    document.getElementById('kpi-cotacoes').textContent = cotacoesEmAndamento.toString(); // Novo KPI
    document.getElementById('kpi-cotacoes-expectativa').textContent = `Expectativa: ${formatCurrency(totalExpectativaCotacao)}`; // Novo span para expectativa
    document.getElementById('kpi-a-receber').textContent = formatCurrency(totalAReceber);
    document.getElementById('kpi-carros').textContent = contagemCarros.toString();
    document.getElementById('kpi-motos').textContent = contagemMotos.toString();
    document.getElementById('kpi-caminhoes').textContent = contagemCaminhoes.toString();
};

// Filtra os registros pelo mês/ano selecionado
const filterRecordsByMonth = () => {
    const monthSelector = document.getElementById('month-selector');
    const [year, month] = monthSelector.value.split('-');
    
    if (!year || !month) {
        // Se não houver seleção, mostra todos
        renderTable(records);
        updateDashboard(records);
        return;
    }

    const filtered = records.filter(record => {
        // Considera a data de pagamento da primeira parcela ou a data de registro para cotações/pagamento total
        
        // 1. Se for Pago Total, usa a data de registro (assumindo que foi pago na data de registro)
        if (record.status_pagamento === 'Pago Total') {
            const recordDate = new Date(record.registration_date);
            return recordDate.getFullYear() == year && (recordDate.getMonth() + 1) == month;
        }
        
        // 2. Se for Cotação, usa a data de registro
        if (record.status_pagamento === 'Cotação em Andamento') {
            const recordDate = new Date(record.registration_date);
            return recordDate.getFullYear() == year && (recordDate.getMonth() + 1) == month;
        }

        // 3. Se for Parcelado, usa a data da primeira parcela paga
        if (record.status_pagamento === 'Parcelado' && record.installments) {
            const firstPaid = record.installments.find(i => i.paid);
            if (firstPaid) {
                const paidDate = new Date(firstPaid.date); // Usamos a data de vencimento como referência
                return paidDate.getFullYear() == year && (paidDate.getMonth() + 1) == month;
            }
        }
        
        return false;
    });

    renderTable(filtered);
    updateDashboard(filtered);
};

// Funçao principal de renderização
const renderAll = () => {
    renderTable();
    updateDashboard();
    saveData();
};


// --- Eventos ---

// Adiciona um novo registro ao enviar o formulário
document.getElementById('add-record-form').addEventListener('submit', function(e) {
    e.preventDefault();

    const statusPagamento = document.getElementById('status_pagamento').value;
    const valorTotal = parseFloat(document.getElementById('valor_total').value);
    const numParcelas = parseInt(document.getElementById('num_parcelas').value) || 0;

    if (isNaN(valorTotal) || valorTotal <= 0) {
        alert('Por favor, insira um Valor de Adesão Total válido.');
        return;
    }
    
    if (statusPagamento === 'Parcelado' && (numParcelas < 1 || numParcelas > 4)) {
        alert('Para status "Parcelado", o número de parcelas deve ser entre 1 e 4.');
        return;
    }
    
    if (statusPagamento === 'Cotação em Andamento' && valorTotal <= 0) {
        alert('Para status "Cotação em Andamento", o Valor Adesão Total será considerado a Expectativa de Recebimento e deve ser maior que zero.');
        return;
    }

    let installments = [];
    if (statusPagamento === 'Parcelado' && numParcelas > 0) {
        const installmentValue = valorTotal / numParcelas;
        const startDate = new Date(); // Data de hoje
        const dates = calculateInstallmentDates(startDate, numParcelas);
        
        installments = dates.map(date => ({
            date: date,
            value: installmentValue,
            paid: false,
            status: 'Em Aberto'
        }));
    }

    const newRecord = {
        id: crypto.randomUUID(), // ID único
        registration_date: new Date().toISOString().split('T')[0], // Data de registro
        nome: document.getElementById('nome').value,
        telefone: document.getElementById('telefone').value,
        placa: document.getElementById('placa').value.toUpperCase(),
        tipo_veiculo: document.getElementById('tipo_veiculo').value,
        valor_total: valorTotal,
        status_pagamento: statusPagamento,
        num_parcelas: numParcelas,
        installments: installments,
    };

    records.push(newRecord);
    renderAll();
    e.target.reset(); // Limpa o formulário após o envio
});

// Inicializa o sistema ao carregar a página
window.onload = loadData;

// Adiciona o listener para o seletor de mês
document.getElementById('month-selector').addEventListener('change', filterRecordsByMonth);

// Função para popular o seletor de mês/ano
const populateMonthSelector = () => {
    const selector = document.getElementById('month-selector');
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    // Adiciona a opção de ver todos
    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = 'Todos os Meses';
    selector.appendChild(allOption);

    // Adiciona os últimos 12 meses
    for (let i = 0; i < 12; i++) {
        let month = currentMonth - i;
        let year = currentYear;

        if (month <= 0) {
            month += 12;
            year -= 1;
        }

        const monthString = month.toString().padStart(2, '0');
        const yearMonth = `${year}-${monthString}`;
        
        const option = document.createElement('option');
        option.value = yearMonth;
        option.textContent = `${monthString}/${year}`;
        selector.appendChild(option);
    }
    
    // Seleciona o mês atual por padrão
    selector.value = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
};

// Chama a função para popular o seletor ao carregar
populateMonthSelector();
