import {
  AbsenceRecord,
  AnnualOvertimeRecord,
  AttendanceRecord,
  DepartmentLeader,
  OvertimeRecord,
  PrecalculatedCatalogs,
  WeeklyMatrixRecord,
} from '../types';
import {
  WorkerInMessage,
  WorkerOutMessage,
  preIndexRecord,
  buildPrecalculatedCatalogs,
} from './dataProcessor.worker';

export { preIndexRecord, buildPrecalculatedCatalogs };

let workerInstance: Worker | null = null;
let messageSeq = 0;
const pendingCallbacks = new Map<string, { resolve: (val: any) => void; reject: (err: any) => void }>();

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL('./dataProcessor.worker.ts', import.meta.url),
        { type: 'module' }
      );
      workerInstance.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
        const { id, success, data, error } = e.data as any;
        const cb = pendingCallbacks.get(id);
        if (cb) {
          pendingCallbacks.delete(id);
          if (success) {
            cb.resolve(data);
          } else {
            cb.reject(new Error(error || 'Worker execution error'));
          }
        }
      };
      workerInstance.onerror = (err) => {
        console.error('DataProcessor Worker error:', err);
      };
    } catch (err) {
      console.warn('No se pudo inicializar el Web Worker, se usará fallback en hilo principal:', err);
      workerInstance = null;
    }
  }
  return workerInstance;
}

export function sendWorkerTask<T = any>(action: WorkerInMessage['action'], payload: any): Promise<T> {
  const worker = getWorker();
  const id = `task_${Date.now()}_${++messageSeq}`;

  if (!worker) {
    // Fallback síncrono si el entorno no soporta Workers (e.g. tests en Node/Vitest)
    return runFallbackSync<T>(action, payload);
  }

  return new Promise<T>((resolve, reject) => {
    pendingCallbacks.set(id, { resolve, reject });
    worker.postMessage({ id, action, payload });
  });
}

async function runFallbackSync<T>(action: WorkerInMessage['action'], payload: any): Promise<T> {
  const { parseWeeklyMatrixWorkbook } = await import('../services/overtimeParser');
  const {
    parseCSVToOvertimeRecords,
    parseCSVToAnnualOvertimeRecords,
    parseCSVToAbsenceRecords,
  } = await import('../services/cloudSync');
  const XLSX = await import('xlsx');

  switch (action) {
    case 'PARSE_WEEKLY_MATRIX': {
      const { arrayBuffer, sourceName, baseTeRecords } = payload;
      const workbook = XLSX.read(arrayBuffer, { type: 'array', cellStyles: true });
      const result = parseWeeklyMatrixWorkbook(workbook, sourceName, baseTeRecords);
      const records = result.records.map(preIndexRecord);
      const overtimeRecords = (result.overtimeRecords || []).map(preIndexRecord);
      return {
        records,
        overtimeRecords,
        stats: result.stats,
      } as unknown as T;
    }

    case 'PARSE_BASE_TE_CSV': {
      const { csvText, reasonsCatalog = [] } = payload;
      const annualRecords = parseCSVToAnnualOvertimeRecords(csvText).map(preIndexRecord);
      const overtimeRecords = parseCSVToOvertimeRecords(csvText, 'GoogleSheets_BioTime_TE.csv', reasonsCatalog).map(preIndexRecord);
      return { annualRecords, overtimeRecords } as unknown as T;
    }

    case 'PARSE_ABSENCES_CSV': {
      const { csvText } = payload;
      const absences = parseCSVToAbsenceRecords(csvText).map(preIndexRecord);
      return { absences } as unknown as T;
    }

    case 'PREINDEX_DATASET': {
      const overtime = (payload.overtime || []).map(preIndexRecord);
      const attendance = (payload.attendance || []).map(preIndexRecord);
      const annualOvertime = (payload.annualOvertime || []).map(preIndexRecord);
      const weeklyMatrix = (payload.weeklyMatrix || []).map(preIndexRecord);
      const absences = (payload.absences || []).map(preIndexRecord);

      const catalogs = buildPrecalculatedCatalogs(
        overtime,
        attendance,
        annualOvertime,
        weeklyMatrix,
        absences,
        payload.activeLeadersCatalog,
        payload.deletedDepts
      );

      return {
        overtime,
        attendance,
        annualOvertime,
        weeklyMatrix,
        absences,
        catalogs,
      } as unknown as T;
    }

    default:
      throw new Error(`Acción desconocida: ${action}`);
  }
}
