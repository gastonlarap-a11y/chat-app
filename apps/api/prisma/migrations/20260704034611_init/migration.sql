BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[users] (
    [id] NVARCHAR(36) NOT NULL,
    [provider] NVARCHAR(20) NOT NULL,
    [provider_id] NVARCHAR(64) NOT NULL,
    [email] NVARCHAR(320),
    [username] NVARCHAR(50) NOT NULL,
    [avatar_url] NVARCHAR(500),
    [last_seen_at] DATETIME2,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [users_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [users_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [users_provider_provider_id_key] UNIQUE NONCLUSTERED ([provider],[provider_id])
);

-- CreateTable
CREATE TABLE [dbo].[servers] (
    [id] NVARCHAR(36) NOT NULL,
    [name] NVARCHAR(100) NOT NULL,
    [invite_code] NVARCHAR(12) NOT NULL,
    [owner_id] NVARCHAR(36) NOT NULL,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [servers_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [servers_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [servers_invite_code_key] UNIQUE NONCLUSTERED ([invite_code])
);

-- CreateTable
CREATE TABLE [dbo].[server_members] (
    [server_id] NVARCHAR(36) NOT NULL,
    [user_id] NVARCHAR(36) NOT NULL,
    [role] NVARCHAR(10) NOT NULL CONSTRAINT [server_members_role_df] DEFAULT 'member',
    [created_at] DATETIME2 NOT NULL CONSTRAINT [server_members_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [server_members_pkey] PRIMARY KEY CLUSTERED ([server_id],[user_id])
);

-- CreateTable
CREATE TABLE [dbo].[channels] (
    [id] NVARCHAR(36) NOT NULL,
    [type] NVARCHAR(10) NOT NULL,
    [server_id] NVARCHAR(36),
    [name] NVARCHAR(100),
    [dm_key] NVARCHAR(80) NOT NULL,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [channels_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [channels_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [channels_dm_key_key] UNIQUE NONCLUSTERED ([dm_key])
);

-- CreateTable
CREATE TABLE [dbo].[dm_participants] (
    [channel_id] NVARCHAR(36) NOT NULL,
    [user_id] NVARCHAR(36) NOT NULL,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [dm_participants_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [dm_participants_pkey] PRIMARY KEY CLUSTERED ([channel_id],[user_id])
);

-- CreateTable
CREATE TABLE [dbo].[messages] (
    [id] BIGINT NOT NULL IDENTITY(1,1),
    [channel_id] NVARCHAR(36) NOT NULL,
    [author_id] NVARCHAR(36) NOT NULL,
    [content] NVARCHAR(2000) NOT NULL,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [messages_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [messages_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [server_members_user_id_idx] ON [dbo].[server_members]([user_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [channels_server_id_idx] ON [dbo].[channels]([server_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [dm_participants_user_id_idx] ON [dbo].[dm_participants]([user_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [messages_channel_id_id_idx] ON [dbo].[messages]([channel_id], [id] DESC);

-- AddForeignKey
ALTER TABLE [dbo].[servers] ADD CONSTRAINT [servers_owner_id_fkey] FOREIGN KEY ([owner_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[server_members] ADD CONSTRAINT [server_members_server_id_fkey] FOREIGN KEY ([server_id]) REFERENCES [dbo].[servers]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[server_members] ADD CONSTRAINT [server_members_user_id_fkey] FOREIGN KEY ([user_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[channels] ADD CONSTRAINT [channels_server_id_fkey] FOREIGN KEY ([server_id]) REFERENCES [dbo].[servers]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[dm_participants] ADD CONSTRAINT [dm_participants_channel_id_fkey] FOREIGN KEY ([channel_id]) REFERENCES [dbo].[channels]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[dm_participants] ADD CONSTRAINT [dm_participants_user_id_fkey] FOREIGN KEY ([user_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[messages] ADD CONSTRAINT [messages_channel_id_fkey] FOREIGN KEY ([channel_id]) REFERENCES [dbo].[channels]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[messages] ADD CONSTRAINT [messages_author_id_fkey] FOREIGN KEY ([author_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
