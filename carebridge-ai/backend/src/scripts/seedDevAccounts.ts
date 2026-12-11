import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { toInternalAuthEmail } from '../services/authService.js';
import type { Role } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface SeedAccount {
  carebridge_id: string;
  full_name: string;
  password: string;
  role: Role;
}

const DEV_ACCOUNTS: SeedAccount[] = [
  {
    carebridge_id: 'CB-DOC-1001',
    full_name: 'Dr. Aarav Sharma',
    password: 'Doc@1001',
    role: 'doctor',
  },
  {
    carebridge_id: 'CB-DOC-1002',
    full_name: 'Dr. Meera Patel',
    password: 'Doc@1002',
    role: 'doctor',
  },
  {
    carebridge_id: 'CB-PAT-2001',
    full_name: 'Rahul Verma',
    password: 'Pat@2001',
    role: 'patient',
  },
  {
    carebridge_id: 'CB-PAT-2002',
    full_name: 'Ananya Desai',
    password: 'Pat@2002',
    role: 'patient',
  },
];

async function ensureAccount(account: SeedAccount): Promise<string> {
  const internalEmail = toInternalAuthEmail(account.carebridge_id);

  const { data: existingProfile } = await supabaseAdmin
    .from('profiles')
    .select('id, carebridge_id')
    .eq('carebridge_id', account.carebridge_id)
    .maybeSingle<{ id: string; carebridge_id: string }>();

  if (existingProfile) {
    logger.info('Seed account already exists, skipping creation', {
      carebridge_id: account.carebridge_id,
      role: account.role,
    });
    return existingProfile.id;
  }

  const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
    email: internalEmail,
    password: account.password,
    email_confirm: true,
    user_metadata: {
      carebridge_id: account.carebridge_id,
      full_name: account.full_name,
      role: account.role,
    },
  });

  if (createError || !created.user) {
    throw new Error(
      `Failed to create auth user for ${account.carebridge_id}: ${createError?.message ?? 'unknown error'}`
    );
  }

  const userId = created.user.id;

  const { error: profileError } = await supabaseAdmin.from('profiles').insert({
    id: userId,
    carebridge_id: account.carebridge_id,
    full_name: account.full_name,
    email: internalEmail,
    role: account.role,
  });

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(userId);
    throw new Error(
      `Failed to create profile for ${account.carebridge_id}: ${profileError.message}`
    );
  }

  logger.info('Created synthetic development account', {
    carebridge_id: account.carebridge_id,
    role: account.role,
  });

  return userId;
}

async function seedRelationshipsAndConsultations(ids: Record<string, string>): Promise<void> {
  const pairs: Array<{ doctor: string; patient: string; notes: string }> = [
    {
      doctor: 'CB-DOC-1001',
      patient: 'CB-PAT-2001',
      notes: 'Synthetic consultation for Rahul Verma with Dr. Aarav Sharma.',
    },
    {
      doctor: 'CB-DOC-1002',
      patient: 'CB-PAT-2002',
      notes: 'Synthetic consultation for Ananya Desai with Dr. Meera Patel.',
    },
  ];

  for (const pair of pairs) {
    const doctorId = ids[pair.doctor];
    const patientId = ids[pair.patient];

    const { error: relError } = await supabaseAdmin
      .from('doctor_patient_relationships')
      .upsert(
        {
          doctor_id: doctorId,
          patient_id: patientId,
          relationship_status: 'active',
        },
        { onConflict: 'doctor_id,patient_id' }
      );

    if (relError) {
      throw new Error(`Failed to link ${pair.doctor} and ${pair.patient}: ${relError.message}`);
    }

    const { data: existingConsult } = await supabaseAdmin
      .from('consultations')
      .select('id')
      .eq('doctor_id', doctorId)
      .eq('patient_id', patientId)
      .limit(1);

    if (!existingConsult || existingConsult.length === 0) {
      const { data: insertedConsult, error: consultError } = await supabaseAdmin
        .from('consultations')
        .insert({
          doctor_id: doctorId,
          patient_id: patientId,
          consultation_date: new Date().toISOString(),
          reason_for_visit: 'Routine post-visit follow-up',
          consultation_notes: pair.notes,
          consultation_status: 'completed',
          patient_visible: true,
        })
        .select('id')
        .single<{ id: string }>();

      if (consultError) {
        throw new Error(`Failed to seed consultation: ${consultError.message}`);
      }

      const { data: existingFollowUps } = await supabaseAdmin
        .from('follow_ups')
        .select('id')
        .eq('doctor_id', doctorId)
        .eq('patient_id', patientId)
        .limit(1);

      if (!existingFollowUps || existingFollowUps.length === 0) {
        const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        await supabaseAdmin.from('follow_ups').insert({
          consultation_id: insertedConsult.id,
          doctor_id: doctorId,
          patient_id: patientId,
          title: 'Complete routine blood panel and review results',
          instructions: 'Fasting blood test before next clinic review.',
          due_date: dueDate,
          status: 'pending',
          patient_visible: true,
        });
      }
    }
  }
}

async function main() {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to run development seed script in production.');
    process.exit(1);
  }

  const ids: Record<string, string> = {};
  for (const account of DEV_ACCOUNTS) {
    ids[account.carebridge_id] = await ensureAccount(account);
  }

  await seedRelationshipsAndConsultations(ids);
  logger.info('Development seed completed successfully');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
