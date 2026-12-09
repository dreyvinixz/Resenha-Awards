// Used only by the local test harness. Measurements travel over the child-process IPC pipe.
process.on('message', message => {
  if (message?.type === 'measure') process.send?.({
    type: 'measure', id: message.id,
    cpu: process.cpuUsage(), rss: process.memoryUsage.rss(), at: Date.now(),
  })
})
