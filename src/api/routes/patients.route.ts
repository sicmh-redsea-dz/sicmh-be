import { Router } from "express";
import { PatientsController } from '../controllers/patients.controller';
import { AttachmentsController } from '../controllers/attachments.controller';
import { AttachmentCaptureController } from '../controllers/attachment-capture.controller';
import { validateGetPatient, validateGetPatients, validatePostPatient, validatePatchPatient, validateDeletePatient } from '../validators/patients.validator';
import { requireAnyPermission, requirePermissions } from '../middlewares/permission.middleware';
import { singleFileUpload } from '../middlewares/upload.middleware';

const router = Router();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store')
  next()
});

const patientController = new PatientsController();
const attachmentsController = new AttachmentsController();
const attachmentCaptureController = new AttachmentCaptureController();

router.get('/:id/clinical-profile',
  requireAnyPermission(['visits.outpatient.read', 'visits.outpatient.update', 'visits.emergency.read', 'visits.emergency.update', 'visits.operating_room.read', 'visits.operating_room.update', 'visits.hospitalization.read', 'visits.hospitalization.update']),
  validateGetPatient,
  patientController.getClinicalProfile.bind(patientController));

router.post(
  '/attachment-capture',
  requirePermissions('attachments.create'),
  attachmentCaptureController.create.bind(attachmentCaptureController)
);
router.get(
  '/attachment-capture/:token',
  requirePermissions('attachments.create'),
  attachmentCaptureController.status.bind(attachmentCaptureController)
);
router.delete(
  '/attachment-capture/:token',
  requirePermissions('attachments.create'),
  attachmentCaptureController.remove.bind(attachmentCaptureController)
);

router.get(
  '/',
  requirePermissions('patients.read'),
  validateGetPatients,
  patientController.getPatients.bind(patientController)
);
router.get(
  '/:id',
  requirePermissions('patients.read'),
  validateGetPatient,
  patientController.getPatient.bind(patientController)
);
router.get(
  '/:id/attachments',
  requirePermissions('attachments.read'),
  validateGetPatient,
  attachmentsController.listByPatient.bind(attachmentsController)
);
router.post(
  '/:id/attachments',
  requirePermissions('attachments.create'),
  validateGetPatient,
  singleFileUpload('file'),
  attachmentsController.upload.bind(attachmentsController)
);
router.post(
  '/new-patient',
  requirePermissions('patients.create'),
  validatePostPatient,
  patientController.insertPatient.bind(patientController)
);
router.patch(
  '/:id',
  requirePermissions('patients.update'),
  validatePatchPatient,
  patientController.updatePatient.bind(patientController)
);
router.delete(
  '/:id',
  requirePermissions('patients.delete'),
  validateDeletePatient,
  patientController.deletePatient.bind(patientController)
);

export { router as patientRoutes };
