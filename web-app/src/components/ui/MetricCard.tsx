'use client';

import { useState } from 'react';
import { Metric } from '@/types/metrics';
import { Activity, Heart, Droplets, Scale, MapPin, FileText, Pencil, Trash2, TestTube } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { HealthCriteria, STATUS_COLORS, HealthStatus } from '@/lib/health-criteria';
import { StatusValue, BloodPressureValue } from '@/components/ui/StatusValue';
import { useMetricManager } from '@/hooks/useMetricManager';
import { EditMetricModal } from '@/components/modals/EditMetricModal';
import { DeleteMetricModal } from '@/components/modals/DeleteMetricModal';
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface MetricCardProps {
  data: Metric;
  isAdmin: boolean;
  onRefresh: () => void;
}

export function MetricCard({ data, isAdmin, onRefresh }: MetricCardProps) {
  const t = useTranslations();
  const locale = useLocale();
  const { renderContext, renderLocation, contextOptions, locationOptions, translateOption } = useMetricManager();
  const dateObj = new Date(data.createdAt);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // ... (Calcul d'estats visuals igual que abans) ...
  let sysStatus: HealthStatus = 'normal';
  let diaStatus: HealthStatus = 'normal';
  let sys = 0, dia = 0;
  if (data.bloodPressure) {
    const parts = data.bloodPressure.split('/');
    if (parts.length === 2) { sys = Number(parts[0]); dia = Number(parts[1]); sysStatus = HealthCriteria.getSystolicStatus(sys); diaStatus = HealthCriteria.getDiastolicStatus(dia); }
  }
  let pulseStatus: HealthStatus = 'normal';
  if (data.pulse) pulseStatus = HealthCriteria.getPulseStatus(data.pulse);
  let spo2Status: HealthStatus = 'normal';
  if (data.spo2) spo2Status = HealthCriteria.getSpO2Status(data.spo2);
  const activeStatuses: HealthStatus[] = [];
  if (data.bloodPressure) { activeStatuses.push(sysStatus); activeStatuses.push(diaStatus); }
  if (data.pulse) activeStatuses.push(pulseStatus);
  if (data.spo2) activeStatuses.push(spo2Status);
  const overallStatus = HealthCriteria.getWorstStatus(activeStatuses);
  const cardStyles = STATUS_COLORS[overallStatus];

  return (
    <>
      <Card className={`rounded-md shadow-sm border border-border ${cardStyles.border} border-l-4 hover:shadow-md transition-shadow overflow-hidden bg-card`}>
        {/* CABECERA */}
        <CardHeader className="p-5 pb-3 border-b border-border flex-row justify-between items-start space-y-0">
          <div className="flex flex-col">
            <span className="h-8 flex items-center text-xs sm:text-sm font-bold text-foreground bg-muted px-2 rounded-md w-fit">
              {dateObj.toLocaleDateString(locale)} <span className="text-muted-foreground mx-1">|</span> {dateObj.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <Button variant="outline" size="icon" aria-label={t('History.edit')} title={t('History.edit')} onClick={() => setIsEditModalOpen(true)} className="h-8 w-8 text-foreground border border-input shadow-sm hover:bg-accent hover:text-accent-foreground hover:border-accent">
                <Pencil size={16} />
              </Button>
              <Button variant="destructive" size="icon" aria-label={t('History.delete')} title={t('History.delete')} onClick={() => setIsDeleteModalOpen(true)} className="h-8 w-8">
                <Trash2 size={16} />
              </Button>
            </div>
          )}
        </CardHeader>

        {/* CUERPO */}
        <CardContent className="p-5 grid grid-cols-2 sm:grid-cols-3 gap-y-6 gap-x-2">
          {data.bloodPressure && (
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1 mb-1 tracking-wider"><Activity size={12} /> {t('Form.bpLabel')}</span>
              <div className="text-2xl font-bold flex items-baseline">
                <BloodPressureValue sys={sys} dia={dia} sysStatus={sysStatus} diaStatus={diaStatus} separatorClassName="text-muted-foreground text-lg font-light mx-0.5" />
              </div>
            </div>
          )}
          {data.pulse && (
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1 mb-1 tracking-wider"><Heart size={12} /> {t('Form.pulseLabel')}</span>
              <div className="text-2xl font-bold flex items-baseline gap-1"><StatusValue value={data.pulse} status={pulseStatus} /> <span className="text-xs text-muted-foreground font-bold">BPM</span></div>
            </div>
          )}
          {data.spo2 && (
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1 mb-1 tracking-wider"><Droplets size={12} /> {t('Form.spo2Label')}</span>
              <div className="text-2xl font-bold flex items-baseline"><StatusValue value={data.spo2} status={spo2Status} /><span className="text-sm text-muted-foreground font-bold">%</span></div>
            </div>
          )}
          {data.weight && (
            <div className="flex flex-col col-span-2 sm:col-span-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1 mb-1 tracking-wider"><Scale size={12} /> {t('Form.weightLabel')}</span>
              <div className="text-2xl font-bold text-foreground flex items-baseline gap-1">{data.weight} <span className="text-xs text-muted-foreground font-bold">kg</span></div>
              {data.weightLocation && <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1 font-medium"><MapPin size={10} /> {renderLocation(data.weightLocation)}</div>}
            </div>
          )}
          {data.ca125 && (
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1 mb-1 tracking-wider"><TestTube size={12} /> {t('Form.ca125Label')}</span>
              <div className="text-2xl font-bold text-foreground flex items-baseline gap-1">{data.ca125}</div>
            </div>
          )}


          {/* FOOTER */}
          {(data.measurementContext || data.notes) && (
            <div className="mt-4 pt-3 border-t border-border col-span-full flex flex-col gap-2">
              {data.measurementContext && <div className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full font-medium inline-block border border-border w-fit">{renderContext(data.measurementContext)}</div>}
              {data.notes && <div className="text-muted-foreground italic flex gap-2 items-start text-[13px] leading-relaxed"><FileText size={14} className="mt-0.5 opacity-50 flex-shrink-0" /><span>{data.notes}</span></div>}
            </div>
          )}
        </CardContent>
      </Card>

      <DeleteMetricModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        metricId={data.id}
        onSuccess={onRefresh}
      />

      <EditMetricModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        metric={data}
        onSuccess={onRefresh}
        contextOptions={contextOptions}
        locationOptions={locationOptions}
        translateOption={translateOption}
      />
    </>
  );
}