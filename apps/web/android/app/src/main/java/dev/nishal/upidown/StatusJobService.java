package dev.nishal.upidown;

import android.app.job.JobParameters;
import android.app.job.JobService;

public class StatusJobService extends JobService {
  private Thread worker;

  @Override
  public boolean onStartJob(JobParameters params) {
    worker = new Thread(() -> {
      boolean ok = StatusStore.refresh(getApplicationContext());
      if (!Thread.currentThread().isInterrupted()) jobFinished(params, !ok);
    }, "upidown-status");
    worker.start();
    return true;
  }

  @Override
  public boolean onStopJob(JobParameters params) {
    if (worker != null) worker.interrupt();
    return true;
  }
}
