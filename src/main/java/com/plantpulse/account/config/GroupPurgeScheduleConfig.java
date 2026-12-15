package com.plantpulse.account.config;

import com.plantpulse.account.service.job.worker.DataCleanupJobWorker;
import org.jobrunr.scheduling.JobScheduler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;

/** Registers the daily archived-group purge; only the worker JVM runs the JobRunr background server. */
@Configuration
@ConditionalOnProperty(name = "org.jobrunr.background-job-server.enabled", havingValue = "true")
public class GroupPurgeScheduleConfig {

    private static final Logger logger = LoggerFactory.getLogger(GroupPurgeScheduleConfig.class);
    static final String RECURRING_JOB_ID = "group-purge";

    private final ObjectProvider<JobScheduler> jobScheduler;
    private final DataCleanupJobWorker worker;
    private final String cron;
    private final boolean enabled;

    public GroupPurgeScheduleConfig(ObjectProvider<JobScheduler> jobScheduler,
                                   DataCleanupJobWorker worker,
                                   @Value("${plantpulse.archive.purge-cron:0 30 2 * * *}") String cron,
                                   @Value("${app.jobrunr.data-cleanup.enabled:true}") boolean enabled) {
        this.jobScheduler = jobScheduler;
        this.worker = worker;
        this.cron = cron;
        this.enabled = enabled;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void registerRecurringPurge() {
        JobScheduler scheduler = jobScheduler.getIfAvailable();
        if (scheduler == null) {
            logger.warn("JobScheduler not available; archived-group purge not scheduled");
            return;
        }
        if (!enabled) {
            scheduler.deleteRecurringJob(RECURRING_JOB_ID);
            logger.info("Archived-group purge disabled (app.jobrunr.data-cleanup.enabled=false)");
            return;
        }
        scheduler.scheduleRecurrently(RECURRING_JOB_ID, cron, worker::runScheduledPurge);
        logger.info("Scheduled recurring job '{}' with cron '{}'", RECURRING_JOB_ID, cron);
    }
}
