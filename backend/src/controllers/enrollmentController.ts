import { Response } from 'express';
import { Enrollment, Course, User, Instructor, Payment } from '../models/index.js';
import { AuthenticatedRequest } from '../middleware/authJwt.js';
import { sequelize } from '../config/database.js';

export class EnrollmentController {
  // CreateEnrollment Godoc
  // @Summary      Записаться на курс
  // @Description  Бронирование места на курсе (разрешение enrollments:create)
  // @Tags         enrollments
  // @Accept       json
  // @Produce      json
  // @Security     BearerAuth
  // @Param        request  body      models.CreateEnrollmentRequest  true  "ID курса"
  // @Success      201      {object}  models.EnrollmentResponse
  // @Failure      400      {object}  models.ErrorResponse
  // @Router       /enrollments [post]
  static async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    const course_id = req.body.course_id || req.body.courseId;
    const userId = req.user?.userId;

    if (!course_id) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'course_id обязателен.' },
      });
      return;
    }

    // Transactional seat decrement & enrollment creation with checks
    const t = await sequelize.transaction();
    try {
      const course = await Course.findByPk(course_id, { transaction: t, lock: t.LOCK.UPDATE });
      if (!course) {
        await t.rollback();
        res.status(404).json({
          success: false,
          error: { code: 'COURSE_NOT_FOUND', message: 'Курс не найден.' },
        });
        return;
      }

      if (course.status !== 'published') {
        await t.rollback();
        res.status(400).json({
          success: false,
          error: { code: 'COURSE_NOT_AVAILABLE', message: 'Курс не доступен для записи (не опубликован).' },
        });
        return;
      }

      if (course.available_seats <= 0) {
        await t.rollback();
        res.status(400).json({
          success: false,
          error: { code: 'NO_SEATS_AVAILABLE', message: 'На этом курсе закончились свободные места' },
        });
        return;
      }

      // Check existing active enrollment inside transaction
      const existing = await Enrollment.findOne({
        where: {
          user_id: userId,
          course_id,
          status: ['pending_payment', 'confirmed'],
        },
        transaction: t,
      });

      if (existing) {
        await t.rollback();
        res.status(409).json({
          success: false,
          error: {
            code: 'ALREADY_ENROLLED',
            message: `Вы уже записаны на данный курс (статус: ${existing.status}).`,
            enrollment_id: existing.id,
          },
        });
        return;
      }

      await course.decrement('available_seats', { by: 1, transaction: t });

      const enrollment = await Enrollment.create(
        {
          user_id: userId!,
          course_id,
          status: 'pending_payment',
          enrolled_at: new Date(),
        },
        { transaction: t }
      );

      await t.commit();

      const created = await Enrollment.findByPk(enrollment.id, {
        include: [{ model: Course, as: 'course' }],
      });

      res.status(201).json({
        success: true,
        message: 'Вы успешно записаны на курс. Место зарезервировано, ожидается оплата.',
        data: created,
      });
    } catch (err: any) {
      await t.rollback();
      res.status(500).json({
        success: false,
        error: { code: 'ENROLLMENT_FAILED', message: 'Не удалось завершить запись на курс.' },
      });
    }
  }

  // GetMyEnrollments Godoc
  // @Summary      Мои записи на курсы
  // @Description  Список курсов текущего студента (разрешение enrollments:view_my)
  // @Tags         enrollments
  // @Accept       json
  // @Produce      json
  // @Security     BearerAuth
  // @Success      200  {object}  models.EnrollmentListResponse
  // @Router       /enrollments/my [get]
  static async getMy(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;

    const enrollments = await Enrollment.findAll({
      where: { user_id: userId },
      include: [
        {
          model: Course,
          as: 'course',
          include: [
            {
              model: Instructor,
              as: 'instructor',
              include: [{ model: User, as: 'user', attributes: ['full_name', 'email'] }],
            },
          ],
        },
        {
          model: Payment,
          as: 'payments',
          attributes: ['id', 'amount', 'status', 'transaction_ref', 'paid_at'],
        },
      ],
      order: [['enrolled_at', 'DESC']],
    });

    res.status(200).json({
      success: true,
      data: enrollments,
    });
  }

  // GetForInstructor Godoc
  // @Summary      Записи студентов на курсы преподавателя
  // @Description  Просмотр записей студентов для преподавателя (разрешение enrollments:view_instructor)
  // @Tags         enrollments
  // @Accept       json
  // @Produce      json
  // @Security     BearerAuth
  // @Success      200  {object}  models.EnrollmentListResponse
  // @Router       /enrollments/instructor [get]
  static async getForInstructor(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    const canViewAll = req.user?.permissions?.includes('courses:view_all');

    const instructor = await Instructor.findOne({ where: { user_id: userId } });
    if (!instructor && !canViewAll) {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'У вас нет профиля преподавателя.' },
      });
      return;
    }

    const courseWhere = canViewAll ? {} : { instructor_id: instructor?.id };

    const enrollments = await Enrollment.findAll({
      include: [
        {
          model: Course,
          as: 'course',
          where: courseWhere,
          required: true,
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'full_name', 'email'],
        },
      ],
      order: [['enrolled_at', 'DESC']],
    });

    res.status(200).json({
      success: true,
      data: enrollments,
    });
  }

  // CancelEnrollment Godoc
  // @Summary      Отменить запись на курс
  // @Description  Отмена записи с возвратом места в квоту (разрешение enrollments:cancel)
  // @Tags         enrollments
  // @Accept       json
  // @Produce      json
  // @Security     BearerAuth
  // @Param        id   path      string  true  "Enrollment ID"
  // @Success      200  {object}  models.SuccessResponse
  // @Failure      403  {object}  models.ErrorResponse
  // @Router       /enrollments/{id} [delete]
  static async cancel(req: AuthenticatedRequest, res: Response): Promise<void> {
    const { id } = req.params;
    const userId = req.user?.userId;
    const canCancelAnyEnrollment =
      req.user?.permissions?.includes('courses:delete') ||
      req.user?.permissions?.includes('users:manage_roles');

    const t = await sequelize.transaction();
    try {
      const enrollment = await Enrollment.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!enrollment) {
        await t.rollback();
        res.status(404).json({
          success: false,
          error: { code: 'ENROLLMENT_NOT_FOUND', message: 'Запись не найдена.' },
        });
        return;
      }

      if (!canCancelAnyEnrollment && enrollment.user_id !== userId) {
        await t.rollback();
        res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Вы можете отменять только свои записи.' },
        });
        return;
      }

      if (enrollment.status === 'cancelled') {
        await t.rollback();
        res.status(400).json({
          success: false,
          error: { code: 'ALREADY_CANCELLED', message: 'Запись уже была отменена ранее.' },
        });
        return;
      }

      const course = await Course.findByPk(enrollment.course_id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      const wasPaid = enrollment.status === 'confirmed';
      if (wasPaid && course?.start_date && new Date(course.start_date) <= new Date()) {
        await t.rollback();
        res.status(400).json({
          success: false,
          error: {
            code: 'COURSE_ALREADY_STARTED',
            message: 'Нельзя отменить оплаченную запись после начала курса.',
          },
        });
        return;
      }

      await enrollment.update({ status: 'cancelled' }, { transaction: t });

      if (course) {
        await course.increment('available_seats', { by: 1, transaction: t });
      }

      await t.commit();

      res.status(200).json({
        success: true,
        refund_initiated: wasPaid,
        message: wasPaid
          ? 'Запись на курс отменена. Возврат средств инициирован — срок зачисления зависит от вашего банка (обычно 3–10 рабочих дней).'
          : 'Запись на курс успешно отменена. Зарезервированное место освобождено.',
      });
    } catch (err: any) {
      await t.rollback();
      res.status(500).json({
        success: false,
        error: { code: 'CANCEL_FAILED', message: 'Не удалось отменить запись.' },
      });
    }
  }
}
