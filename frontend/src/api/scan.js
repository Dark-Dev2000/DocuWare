// Service Scan et OCR — contrat §3.6 (2 endpoints)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceScan = {
  lancer: (formData) =>
    client.post('/scan', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  statut: (id) => client.get(`/scan/${id}`, { params: construireParams({}) }),
};
