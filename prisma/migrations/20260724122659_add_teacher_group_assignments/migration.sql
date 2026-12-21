-- CreateTable
CREATE TABLE "TeacherGroupAssignment" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'TEACHER',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherGroupAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeacherGroupAssignment_teacherId_idx" ON "TeacherGroupAssignment"("teacherId");

-- CreateIndex
CREATE INDEX "TeacherGroupAssignment_groupId_idx" ON "TeacherGroupAssignment"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherGroupAssignment_teacherId_groupId_key" ON "TeacherGroupAssignment"("teacherId", "groupId");

-- AddForeignKey
ALTER TABLE "TeacherGroupAssignment" ADD CONSTRAINT "TeacherGroupAssignment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherGroupAssignment" ADD CONSTRAINT "TeacherGroupAssignment_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
