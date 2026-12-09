
import { Route } from "@/types/routes";
import QRCode from "qrcode";
import { ensureRouteToken, getDriverAccessPortalUrl, getDriverRouteUrl } from "@/hooks/useRouteToken";
import { formatAgentDisplay } from "@/utils/agentDisplay";

const statusTranslations: Record<string, string> = {
  'draft': 'Rascunho',
  'assigned': 'Atribuída',
  'accepted': 'Aceita',
  'in-progress': 'Em Andamento',
  'completed': 'Finalizada',
  'cancelled': 'Cancelada'
};

import { supabase } from "@/integrations/supabase/client";

export const printRoute = async (route: Route) => {
  try {
    // Busca todas as paradas dessa rota em ordem
    const { data: routeStops, error } = await supabase
      .from('route_stops')
      .select('*, service:services(*)')
      .eq('route_id', route.id)
      .order('sequence_number', { ascending: true });

    if (error) {
      console.error("Erro ao buscar detalhes da rota para impressão:", error);
      throw error;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      console.error("Bloqueador de pop-up impediu a abertura da janela de impressão.");
      return;
    }

    // Gerar/recuperar token temporário (12h) e QR Code para inclusão no formulário A4
    let qrDataUrl: string | null = null;
    let accessCode: string | null = null;
    try {
      if (route.status !== 'cancelled') {
        const tokenRecord = await ensureRouteToken(route.id);
        const driverUrl = getDriverRouteUrl(tokenRecord.token);
        qrDataUrl = await QRCode.toDataURL(driverUrl, { width: 140, margin: 1 });
        accessCode = tokenRecord.access_code;
      }
    } catch (tokenErr) {
      console.warn("Não foi possível gerar QR Code na impressão:", tokenErr);
    }
    const accessPortalHost = getDriverAccessPortalUrl().replace(/^https?:\/\//, '');

    const formatTime = (timeStr?: string) => timeStr ? timeStr.substring(0, 5) : "";
    
    let formattedDuration = "-";
    if (route.total_duration) {
      const totalMinutes = Math.floor(route.total_duration / 60);
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      formattedDuration = hours > 0 ? `${hours}h${minutes}min` : `${minutes}min`;
    }

    // Buscar serviços de Início e Fim se forem do tipo "service"
    let startService = null;
    let endService = null;

    if (route.start_location_type === 'service' && route.start_location_reference) {
      const { data } = await supabase
        .from('services')
        .select('*')
        .eq('id', route.start_location_reference)
        .maybeSingle();
      startService = data;
    }

    if (route.end_location_type === 'service' && route.end_location_reference) {
      const { data } = await supabase
        .from('services')
        .select('*')
        .eq('id', route.end_location_reference)
        .maybeSingle();
      endService = data;
    }

    // Montar lista completa de paradas: Início → Intermediárias → Fim
    type PrintStop = { service: any; label?: string };
    const allStops: PrintStop[] = [];

    if (startService) {
      allStops.push({ service: startService, label: 'INÍCIO' });
    }

    (routeStops || []).forEach(stop => {
      // Evitar duplicata se o início ou fim já está nas intermediárias
      const alreadyAdded = allStops.some(s => s.service?.id === stop.service?.id);
      if (!alreadyAdded) {
        allStops.push({ service: stop.service });
      }
    });

    if (endService && !allStops.some(s => s.service?.id === endService.id)) {
      allStops.push({ service: endService, label: 'FIM' });
    }

    // Montando as linhas da tabela
    const rowsHtml = allStops.length > 0
      ? allStops.map((stop, index) => {
          const s = stop.service;
          if (!s) return '';
          const typeBadge = s.type === 'coleta'
            ? '<span class="badge badge-coleta">COLETA</span>'
            : '<span class="badge badge-entrega">ENTREGA</span>';

          const labelBadge = stop.label
            ? `<span class="badge badge-label">${stop.label}</span> `
            : '';

          const serviceIdHtml = s.service_id ? `<div style="margin-top: 5px; font-size: 15px; color: #000; font-weight: 500;">#${s.service_id}</div>` : '';

          const timeWindow = s.time_window 
            ? `<br><small><strong>Janela:</strong> ${formatTime(s.time_window.split(',')[0])} às ${formatTime(s.time_window.split(',')[1])}</small>`
            : '';
            
          const obs = s.observations ? `<br><small><strong>Obs:</strong> ${s.observations}</small>` : '';

          return `
            <tr>
              <td class="text-center"><strong>${index + 1}</strong></td>
              <td>
                <strong>${s.customer_name}</strong><br>
                ${s.phone || '-'}
              </td>
              <td>
                ${labelBadge}${typeBadge}
                ${serviceIdHtml}
              </td>
              <td>
                ${s.address}${s.complement ? ` - <strong>${s.complement}</strong>` : ''}
                ${obs}
                ${timeWindow}
              </td>
              <td class="checkbox-cell"></td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="5" class="text-center">Nenhum serviço atrelado a esta rota.</td></tr>';

    const content = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Rota: ${route.name}</title>
          <style>
            @page { 
              size: A4; 
              margin: 5mm; 
            }
            body { 
              font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; 
              color: #1a1a1a;
              font-size: 14px;
              line-height: 1.4;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            h1 { font-size: 15px; margin-top: 0; margin-bottom: 2px; color: #111; border-bottom: 2px solid #000; padding-bottom: 4px; line-height: 1.1; }
            .header-grid {
              display: grid;
              grid-template-columns: ${qrDataUrl ? '1fr 1fr auto' : '1fr 1fr'};
              gap: 10px;
              align-items: center;
              margin-bottom: 8px;
              background: #f8f9fc;
              padding: 8px 12px;
              border-radius: 6px;
              border: 1px solid #e2e8f0;
            }
            .qr-box {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              background: #fff;
              border: 1px solid #cbd5e1;
              border-radius: 6px;
              padding: 5px 8px;
              text-align: center;
              min-width: 112px;
            }
            .qr-box img {
              width: 84px;
              height: 84px;
              display: block;
            }
            .qr-title {
              font-size: 9px;
              font-weight: bold;
              text-transform: uppercase;
              color: #334155;
              margin-bottom: 2px;
            }
            .qr-code-text {
              font-size: 12px;
              font-weight: bold;
              letter-spacing: 1.5px;
              color: #000;
              margin-top: 2px;
              font-family: monospace;
            }
            .qr-sub {
              font-size: 8px;
              color: #475569;
              margin-top: 1px;
            }
            .info-item { margin-bottom: 4px; font-size: 13px; }
            .label { font-weight: bold; color: #475569; }
            
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 8px 10px;
              text-align: left;
              vertical-align: top;
            }
            th {
              background-color: #f1f5f9;
              font-weight: bold;
              color: #334155;
              font-size: 15px;
            }
            .text-center { text-align: center; }
            .checkbox-cell { width: 50px; }
            
            .badge {
              padding: 4px 10px;
              border-radius: 4px;
              font-size: 11px;
              font-weight: bold;
              display: inline-block;
              color: white;
            }
            .badge-coleta { background-color: #3b82f6; } /* vibe-blue */
            .badge-entrega { background-color: #10b981; } /* vibe-green */
            .badge-label { background-color: #6b7280; font-size: 10px; } /* cinza para INÍCIO/FIM */
            
            .signature-area {
              margin-top: 40px;
              display: flex;
              justify-content: space-between;
              padding: 0 20px;
            }
            .signature-box {
              width: 40%;
              text-align: center;
              border-top: 1px solid #000;
              padding-top: 5px;
              font-size: 14px;
            }
          </style>
        </head>
        <body>
          <h1>ROTA ${route.name.replace(/-/g, '/')} &mdash; ENTREGAS RECICLO SUPRIMENTOS | 31 3226-3662</h1>
          
          <div class="header-grid">
            <div>
              <div class="info-item"><span class="label">Agente/Motorista:</span> ${formatAgentDisplay(route.agent?.name, route.agent_alias)}</div>
              <div class="info-item"><span class="label">Data de Início:</span> ${route.start_time ? new Date(route.start_time).toLocaleString('pt-BR') : '-'}</div>
              <div class="info-item"><span class="label">Status:</span> ${statusTranslations[route.status] || route.status}</div>
            </div>
            <div>
              <div class="info-item"><span class="label">Distância Prevista:</span> ${route.total_distance ? `${(route.total_distance / 1000).toFixed(1)} km` : "-"}</div>
              <div class="info-item"><span class="label">Tempo Previsto:</span> ${formattedDuration}</div>
              <div class="info-item"><span class="label">Qtd de Paradas:</span> ${allStops.length}</div>
            </div>
            ${qrDataUrl ? `
            <div class="qr-box">
              <div class="qr-title">Acesso Entregador</div>
              <img src="${qrDataUrl}" alt="QR Code da Rota" />
              <div class="qr-code-text">${accessCode || ''}</div>
              <div class="qr-sub">${accessPortalHost}</div>
            </div>` : ''}
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 40px;" class="text-center">Seq</th>
                <th style="width: 25%;">Cliente</th>
                <th style="width: 80px;">Tipo</th>
                <th style="width: auto;">Endereço & Detalhes</th>
                <th class="checkbox-cell">Visto</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          
          <div class="signature-area">
            <div class="signature-box">
              Assinatura do Motorista
            </div>
            <div class="signature-box">
              Assinatura do Despacho
            </div>
          </div>
          
          <script>
            // Aguarda as imagens (se houver) carregarem e dispara a impressão
            window.onload = function() {
              setTimeout(() => {
                window.print();
              }, 500);
            }
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(content);
    printWindow.document.close();
  } catch (error) {
    throw error;
  }
};

export { statusTranslations };

/**
 * Copia os dados da rota formatados para WhatsApp na área de transferência.
 * Formato compacto sem nome do destinatário — ideal para oferecer a rota a um entregador.
 */
export const copyRouteToClipboard = async (route: Route): Promise<void> => {
  // 1. Buscar paradas intermediárias com dados do serviço
  const { data: routeStops, error } = await supabase
    .from('route_stops')
    .select('*, service:services(*)')
    .eq('route_id', route.id)
    .order('sequence_number', { ascending: true });

  if (error) throw error;

  // 2. Buscar serviços de Início e Fim (quando do tipo "service")
  let startService: any = null;
  let endService: any = null;

  if ((route as any).start_location_type === 'service' && (route as any).start_location_reference) {
    const { data } = await supabase
      .from('services')
      .select('*')
      .eq('id', (route as any).start_location_reference)
      .maybeSingle();
    startService = data;
  }

  if ((route as any).end_location_type === 'service' && (route as any).end_location_reference) {
    const { data } = await supabase
      .from('services')
      .select('*')
      .eq('id', (route as any).end_location_reference)
      .maybeSingle();
    endService = data;
  }

  // 3. Montar lista completa: Início → Intermediárias → Fim (sem duplicatas)
  type StopEntry = { service: any };
  const allStops: StopEntry[] = [];

  if (startService) {
    allStops.push({ service: startService });
  }

  (routeStops || []).forEach(stop => {
    const alreadyAdded = allStops.some(s => s.service?.id === stop.service?.id);
    if (!alreadyAdded) allStops.push({ service: stop.service });
  });

  if (endService && !allStops.some(s => s.service?.id === endService.id)) {
    allStops.push({ service: endService });
  }

  // 4. Montar o texto formatado
  const totalStops = allStops.length;
  const lines: string[] = [];

  // Título sem data (o nome da rota já costuma conter a data, ex: "MANHÃ 31-08-2026")
  lines.push(`🛵 ROTA ${route.name.toUpperCase()}`);

  // Quilometragem estimada formatada (ex: 48,9km) quando disponível
  const distanceStr = route.total_distance
    ? ` - ${(route.total_distance / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}km`
    : '';
  lines.push(`📍 ${totalStops} PARADA${totalStops !== 1 ? 'S' : ''}${distanceStr}`);
  lines.push('');

  const numberEmojis = ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟'];

  allStops.forEach((stop, index) => {
    const s = stop.service;
    if (!s) return;

    const seq = index < numberEmojis.length ? numberEmojis[index] : `${index + 1}.`;
    const typeIcon = s.type === 'coleta' ? '📥 COLETA' : '📦 ENTREGA';
    const serviceCode = s.service_id ? ` #${s.service_id}` : '';

    // Formatar endereço: remover partes redundantes em caps (cidade, estado, país)
    const rawAddress = (s.address || '').trim();
    // Pega apenas os dois primeiros segmentos separados por vírgula (rua + bairro)
    const addressParts = rawAddress.split(' - ');
    const shortAddress = addressParts.slice(0, 2).join(' - ');

    const complement = s.complement ? ` (${s.complement})` : '';

    lines.push(`${seq} ${typeIcon}${serviceCode}`);
    lines.push(`${shortAddress}${complement}`);

    if (s.observations) {
      lines.push(`Obs: ${s.observations}`);
    }

    lines.push('');
  });

  // Remove a linha em branco final para texto mais limpo
  if (lines[lines.length - 1] === '') lines.pop();

  const text = lines.join('\n');

  await navigator.clipboard.writeText(text);
};
